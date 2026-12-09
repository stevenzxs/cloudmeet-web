local M = {}
local Queue = {}
Queue.__index = Queue

local function now()
    return os.time()
end

function M.new(options)
    options = options or {}
    assert(type(options.http_request) == 'function', 'http_request is required')
    return setmetatable({
        items = {}, capacity = options.capacity or 500,
        max_retries = options.max_retries or 5,
        retry_base_seconds = options.retry_base_seconds or 2,
        clock = options.clock or now,
        http_request = options.http_request,
        stats_data = { depth = 0, overflow = 0, retried = 0, failed = 0, accepted = 0 },
        paused_rooms = {}, draining = false
    }, Queue)
end

function Queue:stats()
    local result = {}
    for key, value in pairs(self.stats_data) do result[key] = value end
    return result
end

function Queue:enqueue(item)
    if not item or type(item.roomName) ~= 'string' or type(item.meetingInstanceId) ~= 'string'
        or type(item.segmentId) ~= 'string' or type(item.timestamp) ~= 'string'
        or type(item.text) ~= 'string' or item.text == '' then
        return false
    end
    if self.paused_rooms[item.roomName] then
        if #self.items >= self.capacity then return false end
        self.paused_rooms[item.roomName] = nil
    end
    if #self.items >= self.capacity then
        self.paused_rooms[item.roomName] = true
        self.stats_data.overflow = self.stats_data.overflow + 1
        return false
    end
    self.items[#self.items + 1] = { payload = item, attempts = 0, queued_at = self.clock(), retry_at = 0 }
    self.stats_data.depth = #self.items
    self.stats_data.accepted = self.stats_data.accepted + 1
    return true
end

function Queue:clear_room(room_name)
    local kept, removed = {}, 0
    for _, entry in ipairs(self.items) do
        if entry.payload.roomName == room_name then removed = removed + 1 else kept[#kept + 1] = entry end
    end
    self.items = kept
    self.stats_data.depth = #kept
    self.paused_rooms[room_name] = nil
    return removed
end

local function find_entry(items, target)
    for index, entry in ipairs(items) do
        if entry == target then return index end
    end
end

function Queue:drain_one()
    if self.draining or #self.items == 0 then return false end
    self.draining = true
    local entry = self.items[1]
    if entry.retry_at > self.clock() then
        self.draining = false
        return false
    end
    entry.attempts = entry.attempts + 1
    self.http_request(entry.payload, function(status)
        self.draining = false
        local index = find_entry(self.items, entry)
        if not index then
            self.stats_data.depth = #self.items
            return
        end
        if status and status >= 200 and status < 300 then
            table.remove(self.items, index)
        elseif entry.attempts <= self.max_retries then
            self.stats_data.retried = self.stats_data.retried + 1
            entry.retry_at = self.clock() + math.min(self.retry_base_seconds * (2 ^ (entry.attempts - 1)), 60)
        else
            table.remove(self.items, index)
            self.stats_data.failed = self.stats_data.failed + 1
        end
        self.stats_data.depth = #self.items
    end)
    return true
end

return M
