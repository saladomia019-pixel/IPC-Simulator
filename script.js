document.addEventListener('DOMContentLoaded', () => {
    const canvas = document.getElementById('simulation-canvas');
    const logContent = document.getElementById('log-content');
    const modeTitle = document.getElementById('current-mode-title');
    const ambientGlow = document.getElementById('ambient-glow');

    let currentMode = 'pipes';
    let mqData = [];
    let shmData = ['Empty', 'Empty', 'Empty', 'Empty'];

    // ── Theme Mapping ─────────────────────────────────────────
    const THEMES = {
        'pipes': { accent: '#00f2ff', rgb: '0, 242, 255' },
        'shared-memory': { accent: '#00ff88', rgb: '0, 255, 136' },
        'message-queues': { accent: '#bc00ff', rgb: '188, 0, 255' }
    };

    // ── Logging System ────────────────────────────────────────
    function log(message, type = 'action') {
        const entry = document.createElement('div');
        const timestamp = new Date().toLocaleTimeString([], {
            hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit'
        });
        
        let prefix = '⚙️';
        if (type === 'action') prefix = '⚡';
        if (type === 'error') prefix = '❌';
        if (type === 'system') prefix = '💎';

        entry.className = `log-entry ${type}`;
        entry.innerHTML = `<span class="log-time">[${timestamp}]</span> <span class="log-prefix">${prefix}</span> ${message}`;
        logContent.appendChild(entry);
        logContent.scrollTop = logContent.scrollHeight;
    }

    // ── Visual Helper (SVG Path Generator) ───────────────────
    function drawSVGConnection(mode) {
        // Remove existing SVG overlays
        const oldSvg = canvas.querySelector('.sim-svg-overlay');
        if (oldSvg) oldSvg.remove();

        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.setAttribute('class', 'sim-svg-overlay');
        
        if (mode === 'pipes') {
            const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
            path.setAttribute('d', 'M 150 175 L 850 175');
            path.setAttribute('class', 'glow-path');
            
            const pulsePath = document.createElementNS('http://www.w3.org/2000/svg', 'path');
            pulsePath.setAttribute('d', 'M 150 175 L 850 175');
            pulsePath.setAttribute('class', 'glow-path-pulse');
            
            svg.append(path, pulsePath);
        } 
        else if (mode === 'shared-memory') {
            const pathA = document.createElementNS('http://www.w3.org/2000/svg', 'path');
            pathA.setAttribute('d', 'M 150 175 H 380');
            pathA.setAttribute('class', 'glow-path');
            
            const pathB = document.createElementNS('http://www.w3.org/2000/svg', 'path');
            pathB.setAttribute('d', 'M 850 175 H 620');
            pathB.setAttribute('class', 'glow-path');

            const pulseA = document.createElementNS('http://www.w3.org/2000/svg', 'path');
            pulseA.setAttribute('d', 'M 150 175 H 380');
            pulseA.setAttribute('class', 'glow-path-pulse');
            
            const pulseB = document.createElementNS('http://www.w3.org/2000/svg', 'path');
            pulseB.setAttribute('d', 'M 850 175 H 620');
            pulseB.setAttribute('class', 'glow-path-pulse');
            
            svg.append(pathA, pathB, pulseA, pulseB);
        }
        else if (mode === 'message-queues') {
            const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
            path.setAttribute('d', 'M 500 70 V 140 M 500 210 V 280');
            path.setAttribute('class', 'glow-path');
            
            const pulse = document.createElementNS('http://www.w3.org/2000/svg', 'path');
            pulse.setAttribute('d', 'M 500 70 V 140 M 500 210 V 280');
            pulse.setAttribute('class', 'glow-path-pulse');
            
            svg.append(path, pulse);
        }
        canvas.appendChild(svg);
        resizePaths();
    }

    // Recalculate dynamic pixel paths based on current DOM dimensions
    function resizePaths() {
        const svg = canvas.querySelector('.sim-svg-overlay');
        if (!svg) return;
        
        const width = canvas.clientWidth;
        const height = canvas.clientHeight;
        svg.setAttribute('viewBox', `0 0 ${width} ${height}`);

        const paths = svg.querySelectorAll('path');
        if (currentMode === 'pipes') {
            paths.forEach(p => p.setAttribute('d', `M ${width * 0.15} ${height * 0.5} H ${width * 0.85}`));
        } else if (currentMode === 'shared-memory') {
            paths[0].setAttribute('d', `M ${width * 0.15} ${height * 0.5} H ${width * 0.5 - 120}`);
            paths[1].setAttribute('d', `M ${width * 0.85} ${height * 0.5} H ${width * 0.5 + 120}`);
            paths[2].setAttribute('d', `M ${width * 0.15} ${height * 0.5} H ${width * 0.5 - 120}`);
            paths[3].setAttribute('d', `M ${width * 0.85} ${height * 0.5} H ${width * 0.5 + 120}`);
        } else if (currentMode === 'message-queues') {
            paths[0].setAttribute('d', `M ${width * 0.5} ${height * 0.2} V ${height * 0.5 - 40} M ${width * 0.5} ${height * 0.5 + 40} V ${height * 0.8}`);
            paths[1].setAttribute('d', `M ${width * 0.5} ${height * 0.2} V ${height * 0.5 - 40} M ${width * 0.5} ${height * 0.5 + 40} V ${height * 0.8}`);
        }
    }

    window.addEventListener('resize', resizePaths);

    function clearCanvas() {
        canvas.innerHTML = '';
    }

    function createProcessNode(name, x, y, label, roleIcon = '⚙️') {
        const pid = Math.floor(Math.random() * 8000) + 1000;
        const node = document.createElement('div');
        node.className = 'process-node';
        node.dataset.type = /prod|writer/i.test(label) ? 'producer' : 'consumer';
        node.style.cssText = `left:${x}%; top:${y}%; transform:translate(-50%,-50%)`;
        
        node.innerHTML = `
            <span class="p-id">PID: ${pid}</span>
            <span class="p-name">${roleIcon} ${name}</span>
            <span class="p-label">${label}</span>
        `;
        return node;
    }

    // ── Simulation Engines ────────────────────────────────────
    const Simulations = {

        pipes: {
            init() {
                clearCanvas();
                const p1 = createProcessNode('Proc_A', 15, 50, 'Writer', '🖊️');
                const p2 = createProcessNode('Proc_B', 85, 50, 'Reader', '📖');
                const pipe = document.createElement('div');
                pipe.className = 'pipe-line';
                
                canvas.append(pipe, p1, p2);
                drawSVGConnection('pipes');
                log('Pipe waveguide channels fully synchronized & initialized.', 'system');
            },

            send(text) {
                if (!text) return;
                
                log(`Proc_A writing data block to pipe: "${text}"`, 'action');

                // Render Capsule packet flow
                const packet = document.createElement('div');
                packet.className = 'packet';
                packet.textContent = text.length > 5 ? text.substring(0, 4) + '..' : text;
                canvas.appendChild(packet);

                packet.animate([
                    { left: '20%', opacity: 1, filter: 'hue-rotate(0deg)' },
                    { left: '80%', opacity: 1, filter: 'hue-rotate(180deg)' },
                    { left: '82%', opacity: 0 }
                ], {
                    duration: 2000,
                    easing: 'cubic-bezier(0.4, 0, 0.2, 1)'
                }).onfinish = () => {
                    packet.remove();
                    log(`Proc_B read from pipe: "${text}"`, 'system');
                };
            }
        },

        'shared-memory': {
            init() {
                clearCanvas();
                const p1 = createProcessNode('Proc_A', 15, 50, 'Writer', '🖊️');
                const p2 = createProcessNode('Proc_B', 85, 50, 'Reader', '📖');

                const block = document.createElement('div');
                block.className = 'shm-block';
                block.id = 'shm-memory-block';
                
                let memoryHtml = '';
                for(let i=0; i<4; i++) {
                     memoryHtml += `<div class="shm-cell">
                        <span class="shm-addr">0x0${i}</span>
                        <span id="shm-val-${i}" class="shm-value-cell">${shmData[i]}</span>
                     </div>`;
                }

                block.innerHTML = `
                    <div class="shm-label">SHARED MEMORY SEGMENT</div>
                    <div class="shm-grid">${memoryHtml}</div>
                `;

                canvas.append(p1, p2, block);
                drawSVGConnection('shared-memory');
                log('Shared memory segment attached with 4 blocks', 'system');
            },

            write(text, address) {
                if (!text) return;
                
                const block = document.getElementById('shm-memory-block');
                const valueEl = document.getElementById(`shm-val-${address}`);
                if (!block) return;
                
                block.classList.add('shm-active');

                shmData[address] = text;

                setTimeout(() => {
                    if (valueEl) valueEl.textContent = shmData[address];
                    log(`Proc_A wrote to shared memory [0x0${address}]: "${text}"`, 'system');
                    
                    block.classList.remove('shm-active');
                }, 800);
            },

            read(address) {
                const block = document.getElementById('shm-memory-block');
                if (!block) return;
                
                block.classList.add('shm-active');

                setTimeout(() => {
                    if (shmData[address] === 'Empty' || shmData[address] === '') {
                        log(`Proc_B read from shared memory [0x0${address}], but the block is uninitialized/empty!`, 'error');
                    } else {
                        log(`Proc_B read from shared memory [0x0${address}]: "${shmData[address]}"`, 'system');
                    }
                    
                    block.classList.remove('shm-active');
                }, 600);
            }
        },

        'message-queues': {
            init() {
                clearCanvas();
                const p1 = createProcessNode('Proc_A', 50, 18, 'Producer', '🛠️');
                const p2 = createProcessNode('Proc_B', 50, 82, 'Consumer', '📥');

                const mq = document.createElement('div');
                mq.className = 'mq-container';
                mq.id = 'mq-buffer';

                canvas.append(p1, p2, mq);
                drawSVGConnection('message-queues');
                renderMQ();
            },

            enqueue(text) {
                if (!text) return;
                
                if (mqData.length >= 6) {
                    log('Queue full! Max 6 messages.', 'error');
                    return;
                }
                
                mqData.push(text);
                log(`Proc_A enqueued: "${text}"`, 'action');
                renderMQ();
            },

            dequeue() {
                if (mqData.length === 0) {
                    log('Queue empty! Proc_B is blocking…', 'error');
                    return;
                }
                
                const msg = mqData.shift();
                log(`Proc_B dequeued: "${msg}"`, 'system');
                renderMQ();
            }
        }
    };

    // ── Render Helpers ────────────────────────────────────────
    function renderMQ() {
        const mq = document.getElementById('mq-buffer');
        if (!mq) return;
        mq.innerHTML = '';
        if (mqData.length === 0) {
            const empty = document.createElement('span');
            empty.className = 'mq-empty';
            empty.textContent = 'Queue FIFO buffer is empty';
            mq.appendChild(empty);
            return;
        }
        mqData.forEach(msg => {
            const item = document.createElement('div');
            item.className = 'mq-item';
            item.textContent = msg;
            mq.appendChild(item);
        });
    }

    // ── Mode Switching ────────────────────────────────────────
    function switchMode(mode) {
        currentMode = mode;

        // Apply active class to side buttons
        document.querySelectorAll('.nav-item').forEach(btn =>
            btn.classList.toggle('active', btn.dataset.mode === mode)
        );

        // Apply CSS themes dynamically for ambient glow and color tokens
        const theme = THEMES[mode];
        document.documentElement.style.setProperty('--theme-accent', theme.accent);
        document.documentElement.style.setProperty('--theme-accent-rgb', theme.rgb);

        // Trigger smooth background glow adjustment
        if (ambientGlow) {
            ambientGlow.style.background = `radial-gradient(circle, rgba(${theme.rgb}, 0.09) 0%, transparent 70%)`;
        }

        // Set top bar title and description
        const modeDesc = document.getElementById('current-mode-desc');
        if (mode === 'pipes') {
            modeTitle.textContent = 'Pipe Communication';
            if (modeDesc) modeDesc.textContent = 'A unidirectional data channel where bytes written by one process are read by another.';
        }
        if (mode === 'shared-memory') {
            modeTitle.textContent = 'Shared Memory Segment';
            if (modeDesc) modeDesc.textContent = 'A raw block of RAM shared between processes, allowing fast, random-access data exchange.';
        }
        if (mode === 'message-queues') {
            modeTitle.textContent = 'Message Queue Channel';
            if (modeDesc) modeDesc.textContent = 'A structured, OS-managed FIFO buffer that stores distinct message packets.';
        }

        // Update control panel Visibility
        document.querySelectorAll('.control-group').forEach(g => g.classList.add('hidden'));
        document.getElementById(`${mode}-controls`).classList.remove('hidden');

        // Re-init simulation canvas
        Simulations[mode].init();
    }

    // ── Event Listeners ───────────────────────────────────────
    document.getElementById('btn-pipes').addEventListener('click', () => switchMode('pipes'));
    document.getElementById('btn-shm').addEventListener('click', () => switchMode('shared-memory'));
    document.getElementById('btn-mq').addEventListener('click', () => switchMode('message-queues'));

    document.getElementById('btn-send-pipe').addEventListener('click', () => {
        const inp = document.getElementById('pipe-input');
        const val = inp.value.trim();
        if (!val) {
            log('Error: Pipe message input cannot be empty! Write operation failed.', 'error');
            return;
        }
        Simulations.pipes.send(val);
        inp.value = '';
    });

    document.getElementById('btn-write-shm').addEventListener('click', () => {
        const inp = document.getElementById('shm-input');
        const addrSelect = document.getElementById('shm-address');
        const val = inp.value.trim();
        const address = addrSelect ? parseInt(addrSelect.value) : 0;
        if (!val) {
            log('Error: Shared Memory input cannot be empty! Write operation failed.', 'error');
            return;
        }
        Simulations['shared-memory'].write(val, address);
        inp.value = '';
    });

    document.getElementById('btn-read-shm').addEventListener('click', () => {
        const addrSelect = document.getElementById('shm-address');
        const address = addrSelect ? parseInt(addrSelect.value) : 0;
        Simulations['shared-memory'].read(address);
    });

    document.getElementById('btn-enqueue').addEventListener('click', () => {
        const inp = document.getElementById('mq-input');
        const val = inp.value.trim();
        if (!val) {
            log('Error: Queue message input cannot be empty! Enqueue operation failed.', 'error');
            return;
        }
        Simulations['message-queues'].enqueue(val);
        inp.value = '';
    });

    document.getElementById('btn-dequeue').addEventListener('click', () => {
        Simulations['message-queues'].dequeue();
    });

    document.getElementById('clear-log').addEventListener('click', () => {
        logContent.innerHTML = '';
        log('Local Kernel event records purged.', 'system');
    });

    // Start with default mode
    switchMode('pipes');
});
