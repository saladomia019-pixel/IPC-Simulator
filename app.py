from flask import Flask, jsonify, request, send_from_directory
from flask_cors import CORS
import threading

app = Flask(__name__, static_folder='.')
CORS(app)




pipe_lock = threading.Lock()
shm_lock = threading.Lock()
mq_lock = threading.Lock()

# Shared data stores
pipe_buffer = []          
shared_memory = ["Empty", "Empty", "Empty", "Empty"]   
message_queue = []         


# ============================================
# PIPE Endpoints
# ============================================

@app.route('/api/pipe/send', methods=['POST'])
def pipe_send():
    """Send a message through the pipe."""
    data = request.get_json()
    msg = data.get('message', '')

    if not msg:
        return jsonify({"error": "No message provided"}), 400

    # Acquire lock before writing
    pipe_lock.acquire()

    pipe_buffer.append(msg)
    result = {
        "status": "sent",
        "message": msg,
        "lock": "acquired before write, released after"
    }

    # Release lock after writing
    pipe_lock.release()

    return jsonify(result)


@app.route('/api/pipe/receive', methods=['GET'])
def pipe_receive():
    """Receive a message from the pipe."""

    # Acquire lock before reading
    pipe_lock.acquire()

    if len(pipe_buffer) == 0:
        pipe_lock.release()
        return jsonify({"status": "empty", "message": None})

    msg = pipe_buffer.pop(0)
    result = {
        "status": "received",
        "message": msg,
        "lock": "acquired before read, released after"
    }

    # Release lock after reading
    pipe_lock.release()

    return jsonify(result)


# ============================================
# SHARED MEMORY Endpoints
# ============================================

@app.route('/api/shm/write', methods=['POST'])
def shm_write():
    """Write data to shared memory."""
    global shared_memory
    data = request.get_json()
    value = data.get('data', '')
    address = data.get('address', 0)

    try:
        address = int(address)
        if address < 0 or address >= len(shared_memory):
            raise ValueError()
    except ValueError:
        return jsonify({"error": "Invalid address"}), 400

    if not value:
        return jsonify({"error": "No data provided"}), 400

    # Acquire lock before writing to shared memory
    shm_lock.acquire()

    shared_memory[address] = value
    result = {
        "status": "written",
        "data": shared_memory[address],
        "address": f"0x0{address}",
        "lock": "acquired before write, released after"
    }

    # Release lock after writing
    shm_lock.release()

    return jsonify(result)


@app.route('/api/shm/read', methods=['GET'])
def shm_read():
    """Read data from shared memory."""
    address = request.args.get('address', default=None)

    # Acquire lock before reading shared memory
    shm_lock.acquire()

    if address is not None:
        try:
            address = int(address)
            if address < 0 or address >= len(shared_memory):
                raise ValueError()
            read_data = shared_memory[address]
            addr_str = f"0x0{address}"
        except ValueError:
            shm_lock.release()
            return jsonify({"error": "Invalid address"}), 400
    else:
        read_data = list(shared_memory)
        addr_str = "0x00-0x03"

    result = {
        "status": "read",
        "data": read_data,
        "address": addr_str,
        "lock": "acquired before read, released after"
    }

    # Release lock after reading
    shm_lock.release()

    return jsonify(result)


# ============================================
# MESSAGE QUEUE Endpoints
# ============================================

@app.route('/api/mq/enqueue', methods=['POST'])
def mq_enqueue():
    """Add a message to the queue."""
    data = request.get_json()
    msg = data.get('message', '')

    if not msg:
        return jsonify({"error": "No message provided"}), 400

    # Acquire lock before adding to queue
    mq_lock.acquire()

    if len(message_queue) >= 6:
        mq_lock.release()
        return jsonify({"error": "Queue full! Max 6 messages."}), 400

    message_queue.append(msg)
    result = {
        "status": "enqueued",
        "message": msg,
        "queue_size": len(message_queue),
        "queue": list(message_queue),
        "lock": "acquired before enqueue, released after"
    }

    # Release lock after adding
    mq_lock.release()

    return jsonify(result)


@app.route('/api/mq/dequeue', methods=['POST'])
def mq_dequeue():
    """Remove a message from the queue."""

    # Acquire lock before removing from queue
    mq_lock.acquire()

    if len(message_queue) == 0:
        mq_lock.release()
        return jsonify({"status": "empty", "message": None, "queue": []})

    msg = message_queue.pop(0)
    result = {
        "status": "dequeued",
        "message": msg,
        "queue_size": len(message_queue),
        "queue": list(message_queue),
        "lock": "acquired before dequeue, released after"
    }

    # Release lock after removing
    mq_lock.release()

    return jsonify(result)


# ============================================
# STATUS Endpoint
# ============================================

@app.route('/api/status', methods=['GET'])
def status():
    """Get the current status of all IPC components."""
    return jsonify({
        "status": "active",
        "pipe": {
            "buffer_size": len(pipe_buffer),
            "lock_state": "acquired" if pipe_lock.locked() else "released"
        },
        "shared_memory": {
            "data": shared_memory,
            "lock_state": "acquired" if shm_lock.locked() else "released"
        },
        "message_queue": {
            "size": len(message_queue),
            "messages": list(message_queue),
            "lock_state": "acquired" if mq_lock.locked() else "released"
        },
        "sync_method": "acquire/release (threading.Lock)"
    })


# ============================================
# Serve Static Files (HTML/CSS/JS)
# ============================================

@app.route('/')
def serve_index():
    return send_from_directory('.', 'index.html')


@app.route('/<path:filename>')
def serve_static(filename):
    return send_from_directory('.', filename)


# ============================================
# Run Server
# ============================================

if __name__ == '__main__':
    port = 5000
    app.run(host='127.0.0.1', port=port, debug=True)
