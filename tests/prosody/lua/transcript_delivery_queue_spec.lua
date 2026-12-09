local Queue = require 'transcript_delivery_queue'
local function item(room_name, text)
    return { roomName = room_name, meetingInstanceId = 'instance', segmentId = text,
        timestamp = '2026-12-09T00:00:00Z', text = text }
end

describe('transcript_delivery_queue', function()
    it('bounds queue, reports overflow without exposing payload, and accepts after space is freed', function()
        local sent = {}
        local q = Queue.new({ capacity = 1, max_retries = 0, http_request = function(item, done)
            sent[#sent + 1] = item
            done(200)
        end })
        assert.is_true(q:enqueue(item('123456789', 'secret')))
        assert.is_false(q:enqueue(item('987654321', 'private')))
        assert.are.equal(1, q:stats().overflow)
        assert.is_nil(q:stats().last_error)
        q:drain_one()
        assert.are.equal(1, #sent)
        assert.are.equal('secret', sent[1].text)
        assert.is_true(q:enqueue(item('987654321', 'private')))
    end)

    it('retries transient errors only up to the configured limit and counts terminal loss', function()
        local attempts = 0
        local q = Queue.new({ capacity = 2, max_retries = 2, retry_base_seconds = 0,
            http_request = function(_, done) attempts = attempts + 1; done(503) end,
            clock = function() return 0 end })
        assert.is_true(q:enqueue(item('123456789', 'no-log')))
        q:drain_one(); q:drain_one(); q:drain_one()
        assert.are.equal(3, attempts)
        assert.are.equal(1, q:stats().failed)
    end)

    it('clears pending payloads for a room without affecting other rooms', function()
        local q = Queue.new({ capacity = 3, max_retries = 0, http_request = function(_, done) done(200) end })
        q:enqueue(item('111111111', 'first'))
        q:enqueue(item('222222222', 'second'))
        assert.are.equal(1, q:clear_room('111111111'))
        assert.are.equal(1, q:stats().depth)
    end)

    it('does not remove another room item when a cleared in-flight request completes', function()
        local pending_done
        local sent = {}
        local q = Queue.new({ capacity = 3, http_request = function(item, done)
            sent[#sent + 1] = item
            if #sent == 1 then pending_done = done end
        end })
        q:enqueue(item('111111111', 'in-flight'))
        q:enqueue(item('222222222', 'keep-me'))

        q:drain_one()
        assert.are.equal(1, q:clear_room('111111111'))
        pending_done(200)

        assert.are.equal(1, q:stats().depth)
        assert.is_true(q:drain_one())
        assert.are.equal('keep-me', sent[2].text)
    end)
end)
