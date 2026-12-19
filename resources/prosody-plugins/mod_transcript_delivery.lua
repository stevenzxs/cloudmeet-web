local http = require 'net.http'
local json = require 'cjson.safe'
local timer = require 'util.timer'
local Queue = module:require 'transcript_delivery_queue'

local endpoint = module:get_option_string('transcript_delivery_endpoint')
local service_token = module:get_option_string('transcript_delivery_service_token')
local capacity = module:get_option_number('transcript_delivery_queue_capacity', 500)
local max_retries = module:get_option_number('transcript_delivery_max_retries', 5)

if not endpoint or not endpoint:match('^https://') or not service_token or service_token == '' then
    module:log('error', 'Transcript delivery disabled: HTTPS endpoint and service token are required')
    return
end

local function post(item, done)
    local body = json.encode(item)
    http.request(endpoint, {
        method = 'POST',
        headers = {
            ['Content-Type'] = 'application/json',
            ['X-CloudMeet-Service-Token'] = service_token
        },
        body = body
    }, function(_, status)
        done(status)
    end)
end

local queue = Queue.new({ capacity = capacity, max_retries = max_retries, http_request = post })

module:hook('jitsi-transcript-received', function(event)
    local room = event.room
    local transcript = event.transcription
    if not room or type(room.jid) ~= 'string' or type(transcript) ~= 'table'
        or type(transcript.session_id) ~= 'string' then return end

    local alternatives = transcript.transcript
    local first = type(alternatives) == 'table' and alternatives[1] or nil
    local text = type(first) == 'table' and first.text or nil
    local timestamp = transcript.timestamp
    local segment_id = transcript.message_id
    if type(text) ~= 'string' or text:match('^%s*$') or type(timestamp) ~= 'string'
        or type(segment_id) ~= 'string' or segment_id == '' then return end

    local speaker = transcript.participant and transcript.participant.id or nil
    local speaker_name = transcript.participant and transcript.participant.name or nil
    if type(speaker_name) ~= 'string' or speaker_name == '' then speaker_name = nil end
    local room_name = room.jid:match('^([^@]+)@')
    if not room_name then return end
    local accepted = queue:enqueue({
        roomName = room_name, meetingInstanceId = transcript.session_id,
        segmentId = segment_id, timestamp = timestamp, text = text, speakerId = speaker, speakerName = speaker_name
    })
    if not accepted then
        module:log('error', 'Transcript queue capacity reached or room paused; room=%s depth=%d overflow=%d',
            room_name, queue:stats().depth, queue:stats().overflow)
    end
end)

timer.add_task(0, function()
    queue:drain_one()
    return 1
end)

module:hook('muc-room-destroyed', function(event)
    if event.room and event.room.jid then
        local room_name = event.room.jid:match('^([^@]+)@')
        if room_name then
            local removed = queue:clear_room(room_name)
            module:log('info', 'Cleared pending transcript segments for ended room; room=%s count=%d', room_name, removed)
        end
    end
end)

module:log('info', 'Transcript delivery enabled; bounded queue capacity=%d', capacity)
