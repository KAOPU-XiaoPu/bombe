// Enigma & Bombe Simulator Logic

// --- Constants & Configurations ---
const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

// Historical Rotor Wirings (M3 Army/Navy)
// Input:  A B C D E F G H I J K L M N O P Q R S T U V W X Y Z
// Output: (Mapped character)
const ROTOR_DATA = {
    'I': { wiring: "EKMFLGDQVZNTOWYHXUSPAIBRCJ", notch: 'Q' },
    'II': { wiring: "AJDKSIRUXBLHWTMCQGZNPYFVOE", notch: 'E' },
    'III': { wiring: "BDFHJLCPRTXVZNYEIWGAKMUSQO", notch: 'V' }
};

const REFLECTOR_B = "YRUHQSLDPXNGOKMIEBFZCWVJAT";

// Helper: Number <-> Char conversion
const toInt = (char) => ALPHABET.indexOf(char);
const toChar = (num) => ALPHABET[(num + 26) % 26];

// --- Class: Rotor ---
class Rotor {
    constructor(type, initialPosition = 'A', ringSetting = 'A') {
        this.type = type;
        this.wiring = ROTOR_DATA[type].wiring;
        this.notch = ROTOR_DATA[type].notch;
        this.position = toInt(initialPosition); // 0-25
        this.ringSetting = toInt(ringSetting);  // 0-25 (Not fully implemented in UI yet, default 0)
    }

    // Step the rotor forward
    step() {
        this.position = (this.position + 1) % 26;
        return this.position;
    }

    // Check if notch is at turnover position
    isAtNotch() {
        return toChar(this.position) === this.notch;
    }

    // Forward Signal: Right -> Left
    forward(signalIndex) {
        // Input pin -> apply offset -> wiring -> output pin -> remove offset
        // Formula: (Wiring[(Input + Pos) % 26] - Pos) % 26
        const shiftedIndex = (signalIndex + this.position) % 26;
        const wiringChar = this.wiring[shiftedIndex];
        const wiringIndex = toInt(wiringChar);
        return (wiringIndex - this.position + 26) % 26;
    }

    // Backward Signal: Left -> Right (after reflector)
    backward(signalIndex) {
        // Inverse of forward: Find index in wiring where char matches
        // Input pin -> apply offset -> find index in wiring -> output pin -> remove offset
        const shiftedIndex = (signalIndex + this.position) % 26;
        const wiringChar = toChar(shiftedIndex);
        const wiringIndex = this.wiring.indexOf(wiringChar); // Find where it comes from
        return (wiringIndex - this.position + 26) % 26;
    }
    
    setPosition(char) {
        this.position = toInt(char);
    }
    
    getPositionChar() {
        return toChar(this.position);
    }
}

// --- Class: Enigma Machine ---
class EnigmaMachine {
    constructor() {
        // Setup default M3: Rotors I, II, III (Left to Right)
        this.rotors = [
            new Rotor('I'),   // Left (Slow)
            new Rotor('II'),  // Middle
            new Rotor('III')  // Right (Fast)
        ];
        this.reflector = REFLECTOR_B;
        this.plugboard = new Map(); // Simple char -> char mapping
    }

    setRotorPositions(p1, p2, p3) {
        this.rotors[0].setPosition(p1);
        this.rotors[1].setPosition(p2);
        this.rotors[2].setPosition(p3);
    }

    setPlugboard(configString) {
        this.plugboard.clear();
        const pairs = configString.toUpperCase().split(/\s+/);
        pairs.forEach(pair => {
            if (pair.length === 2) {
                const a = pair[0];
                const b = pair[1];
                this.plugboard.set(a, b);
                this.plugboard.set(b, a);
            }
        });
        console.log("Plugboard set:", this.plugboard);
    }

    // Process a single key press
    encryptChar(inputChar) {
        // 1. Rotate Rotors (Double Stepping Mechanism)
        const left = this.rotors[0];
        const middle = this.rotors[1];
        const right = this.rotors[2];

        // Right rotor always steps
        // Middle steps if Right is at notch OR Middle is at notch (double step)
        // Left steps if Middle is at notch
        
        const rightAtNotch = right.isAtNotch();
        const middleAtNotch = middle.isAtNotch();

        if (middleAtNotch) {
            left.step();
            middle.step(); // Double stepping behavior
        } else if (rightAtNotch) {
            middle.step();
        }
        
        right.step();

        // 2. Signal Path
        let signal = toInt(inputChar);

        // Plugboard In
        if (this.plugboard.has(inputChar)) {
            signal = toInt(this.plugboard.get(inputChar));
        }

        // Rotors Right -> Left
        signal = right.forward(signal);
        signal = middle.forward(signal);
        signal = left.forward(signal);

        // Reflector
        const reflectorChar = this.reflector[signal];
        signal = toInt(reflectorChar);

        // Rotors Left -> Right
        signal = left.backward(signal);
        signal = middle.backward(signal);
        signal = right.backward(signal);

        // Plugboard Out
        let outputChar = toChar(signal);
        if (this.plugboard.has(outputChar)) {
            outputChar = this.plugboard.get(outputChar);
        }

        return outputChar;
    }
}

// --- UI Controller ---
const enigma = new EnigmaMachine();

// DOM Elements
const keys = document.querySelectorAll('.key');
const lamps = document.querySelectorAll('.lamp');
// outputTape is now defined later as part of IO panel controls
const rotorElements = [
    document.getElementById('rotor-left'),
    document.getElementById('rotor-middle'),
    document.getElementById('rotor-right')
];

// Initialize UI
function updateRotorUI() {
    rotorElements.forEach((el, index) => {
        const char = enigma.rotors[index].getPositionChar();
        el.querySelector('.rotor-window').textContent = char;
    });
}

// Event Listeners for Rotors
rotorElements.forEach((el, index) => {
    el.querySelector('.up').addEventListener('click', () => {
        enigma.rotors[index].position = (enigma.rotors[index].position + 1) % 26;
        updateRotorUI();
        if (historyStack.length === 0) enigmaInitialKey = null;
    });
    el.querySelector('.down').addEventListener('click', () => {
        enigma.rotors[index].position = (enigma.rotors[index].position - 1 + 26) % 26;
        updateRotorUI();
        if (historyStack.length === 0) enigmaInitialKey = null;
    });
});

const inputHistory = document.getElementById('input-history');
const outputTape = document.getElementById('output-tape'); // This was just textContent before, now it's input value
const btnBackspace = document.getElementById('btn-backspace');
const btnClear = document.getElementById('btn-clear');
const btnCopy = document.getElementById('btn-copy');

// Store history stack
const historyStack = [];
let enigmaInitialKey = null;

const originalEncrypt = enigma.encryptChar.bind(enigma);
enigma.encryptChar = function(char) {
    if (enigmaInitialKey === null) {
        enigmaInitialKey = [
            this.rotors[0].getPositionChar(),
            this.rotors[1].getPositionChar(),
            this.rotors[2].getPositionChar()
        ].join('');
    }
    historyStack.push({
        rotors: [this.rotors[0].position, this.rotors[1].position, this.rotors[2].position],
        input: char
    });
    return originalEncrypt(char);
};

// Event Listeners for Keyboard
keys.forEach(key => {
    key.addEventListener('mousedown', () => {
        const char = key.dataset.char;
        
        // Encrypt
        const encryptedChar = enigma.encryptChar(char);
        
        // UI Updates
        updateRotorUI(); // Rotors moved
        
        // Light up lamp
        const lamp = document.querySelector(`.lamp[data-char="${encryptedChar}"]`);
        if (lamp) {
            lamp.classList.add('active');
            
            // Remove active class after release (simulated here for click)
            setTimeout(() => lamp.classList.remove('active'), 200);
        }
        
        // Add to history and tape
        inputHistory.value += char;
        outputTape.value += encryptedChar;
    });
});

// Backspace functionality
btnBackspace.addEventListener('click', () => {
    if (historyStack.length === 0) return;
    
    // Restore previous state
    const lastState = historyStack.pop();
    enigma.rotors[0].position = lastState.rotors[0];
    enigma.rotors[1].position = lastState.rotors[1];
    enigma.rotors[2].position = lastState.rotors[2];
    
    updateRotorUI();
    
    // Update text fields
    inputHistory.value = inputHistory.value.slice(0, -1);
    outputTape.value = outputTape.value.slice(0, -1);
});

btnClear.addEventListener('click', () => {
    inputHistory.value = '';
    outputTape.value = '';
    historyStack.length = 0;
    enigmaInitialKey = null;
});

// Copy functionality
btnCopy.addEventListener('click', () => {
    if (outputTape.value) {
        navigator.clipboard.writeText(outputTape.value).then(() => {
            const originalText = btnCopy.textContent;
            btnCopy.textContent = "已复制";
            setTimeout(() => btnCopy.textContent = "复制 (Copy)", 1500);
        });
    } else {
        alert("没有密文可复制！");
    }
});

// Plugboard Apply (Removed from UI but keep logic just in case)
/*
document.getElementById('apply-plugboard').addEventListener('click', () => {
    const config = document.getElementById('plugboard-config').value;
    enigma.setPlugboard(config);
    alert('插线板设置已更新！');
});
*/


// --- Bombe Logic ---

class BombeMachine {
    constructor() {
        this.candidates = [];
        this.isRunning = false;
        this.timer = null;
        // Current checking position
        this.currentPos = [0, 0, 0]; 
        // Visual drums
        this.drums = [];
    }

    // Generate Menu (Simplified: Just verify consistency for now)
    // Real Bombe creates a graph. We will just store the pairs and offsets.
    parseCrib(ciphertext, crib) {
        const pairs = [];
        for (let i = 0; i < Math.min(ciphertext.length, crib.length); i++) {
            pairs.push({
                plain: ciphertext[i], // Enigma is symmetric, so order doesn't matter for checking
                cipher: crib[i],
                offset: i
            });
        }
        return pairs;
    }

    // Check if a specific rotor configuration is valid given the crib
    checkConfiguration(r1, r2, r3, pairs) {
        // Create a temporary Enigma for checking
        // We assume Rotors I, II, III for simplicity
        const testEnigma = new EnigmaMachine();
        
        // We need to test if there exists ANY valid plugboard configuration
        // consistent with these rotor positions.
        
        // Hypothesis: Assume Plugboard(A) = A. 
        // Then trace the logic. If contradiction, try Plugboard(A) = B...
        // If NO Plugboard settings work, then this rotor pos is invalid.
        // If ONE works, it's a candidate.
        
        // Optimization: Just check if the core Enigma (without plugboard)
        // produces a consistent permutation pattern.
        // Actually, without knowing the Plugboard, it's hard to verify directly
        // unless we deduce the plugboard.
        
        // Let's try a deduction approach for the first pair:
        // Pair 0: Plain 'A', Cipher 'X'. Offset 0.
        // Core_Enigma_Pos0('A') -> 'M' (hypothetically)
        // So we need Plugboard('A') -> input to core -> ... -> output from core -> Plugboard('X')
        // This is getting complex for JS real-time.
        
        // SIMPLIFIED STRATEGY FOR DEMO:
        // We will search for the Rotor Settings assuming NO PLUGBOARD (or very simple one).
        // OR, we assume the user just wants to see the mechanic of "checking".
        // Let's implement a checker that assumes:
        // "If we set the rotors here, does Plain[i] encrypt to Cipher[i]?"
        // This effectively searches for the key assuming Identity Plugboard.
        // To make it more "Bombe-like", we can try to deduce ONE plug swap.
        
        let validCount = 0;
        
        for (let pair of pairs) {
            // Set positions with offset
            // Note: This is slow because we reset rotors every char. 
            // In real Bombe, rotors spin together.
            
            // Calculate step offset
            // Enigma stepping is complex. For short cribs (<26), 
            // usually only right rotor moves, maybe middle.
            // We will simulate exact stepping from the base position (r1,r2,r3).
            
            testEnigma.setRotorPositions(toChar(r1), toChar(r2), toChar(r3));
            
            // Advance rotors 'pair.offset' times
            for(let k=0; k<pair.offset; k++) {
                const l = testEnigma.rotors[0];
                const m = testEnigma.rotors[1];
                const r = testEnigma.rotors[2];
                if (m.isAtNotch()) { l.step(); m.step(); }
                else if (r.isAtNotch()) { m.step(); }
                r.step();
            }
            
            // Encrypt without plugboard (we cleared it in constructor default)
            // But we need to bypass the plugboard logic in Enigma class or ensure it's empty.
            // The new EnigmaMachine() has empty plugboard.
            
            // Check: Encrypt(Plain) == Cipher?
            const res = testEnigma.encryptChar(pair.plain);
            if (res === pair.cipher) {
                validCount++;
            }
        }
        
        // If all characters match (assuming no plugboard), it's a definite hit.
        // If user used a plugboard, this simple checker will fail.
        // BUT, for the visualization purpose, we will finding the "Core Settings".
        return validCount === pairs.length;
    }

    start(ciphertext, crib, onUpdate, onFound, onFinish) {
        if (this.isRunning) return;
        this.isRunning = true;
        this.candidates = [];
        this.currentPos = [0, 0, 0]; // Start at AAA
        
        const pairs = this.parseCrib(ciphertext, crib);
        
        // We will process in chunks to allow UI updates
        const batchSize = 100; 
        
        this.timer = setInterval(() => {
            if (!this.isRunning) {
                clearInterval(this.timer);
                return;
            }

            for (let i = 0; i < batchSize; i++) {
                // Check current
                const [r1, r2, r3] = this.currentPos;
                
                if (this.checkConfiguration(r1, r2, r3, pairs)) {
                    const sol = `${toChar(r1)}${toChar(r2)}${toChar(r3)}`;
                    this.candidates.push(sol);
                    onFound(sol);
                    this.stop();
                    onFinish();
                    return;
                }

                // Advance
                this.currentPos[2]++;
                if (this.currentPos[2] >= 26) {
                    this.currentPos[2] = 0;
                    this.currentPos[1]++;
                    if (this.currentPos[1] >= 26) {
                        this.currentPos[1] = 0;
                        this.currentPos[0]++;
                        if (this.currentPos[0] >= 26) {
                            // Done
                            this.stop();
                            onFinish();
                            return;
                        }
                    }
                }
            }
            
            // Update UI with current position
            onUpdate(this.currentPos);
            
        }, 10); // Fast interval
    }

    stop() {
        this.isRunning = false;
        clearInterval(this.timer);
    }
}

// --- Bombe UI Integration ---
const bombe = new BombeMachine();
const bombeState = document.getElementById('bombe-state');
const drumVisuals = document.getElementById('drum-visuals');
const drumContainer = document.querySelector('.drum-container');
const scanningStatus = document.getElementById('scanning-status');
const menuDiagram = document.getElementById('menu-diagram');

function initDrums() {
    drumContainer.innerHTML = '';
    bombe.drums = [];
    for (let i = 0; i < 3; i++) {
        const d = document.createElement('div');
        d.className = 'drum-icon';
        d.textContent = 'A';
        drumContainer.appendChild(d);
        bombe.drums.push(d);
    }
}
initDrums();

// --- Bombe Animation (Rotating Drums SVG) ---
const BOMBE_ROWS = 3;
const BOMBE_COLS = 3;
let bombeAnimFrameId = null;
let bombeAnimRunning = false;
let bombeCircles = [];

function initBombeAnimation() {
    menuDiagram.innerHTML = '';
    bombeCircles = [];

    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('width', '100%');
    svg.setAttribute('height', '100%');
    svg.setAttribute('viewBox', '0 0 200 180');
    svg.style.display = 'block';

    const colGap = 60;
    const rowGap = 52;
    const startX = 40;
    const startY = 30;
    const r = 18;

    for (let row = 0; row < BOMBE_ROWS; row++) {
        const rowCircles = [];
        for (let col = 0; col < BOMBE_COLS; col++) {
            const cx = startX + col * colGap;
            const cy = startY + row * rowGap;

            const g = document.createElementNS(svgNS, 'g');

            const bgCircle = document.createElementNS(svgNS, 'circle');
            bgCircle.setAttribute('cx', cx);
            bgCircle.setAttribute('cy', cy);
            bgCircle.setAttribute('r', r);
            bgCircle.setAttribute('fill', '#111');
            bgCircle.setAttribute('stroke', '#555');
            bgCircle.setAttribute('stroke-width', '2');
            g.appendChild(bgCircle);

            const arc = document.createElementNS(svgNS, 'circle');
            arc.setAttribute('cx', cx);
            arc.setAttribute('cy', cy);
            arc.setAttribute('r', r - 2);
            arc.setAttribute('fill', 'none');
            arc.setAttribute('stroke', '#ffcc00');
            arc.setAttribute('stroke-width', '2');
            arc.setAttribute('stroke-dasharray', `${Math.PI * (r - 2) * 0.3} ${Math.PI * (r - 2) * 1.7}`);
            arc.setAttribute('stroke-linecap', 'round');
            arc.setAttribute('opacity', '0.6');
            arc.dataset.baseOffset = (row * BOMBE_COLS + col) * 37;
            g.appendChild(arc);

            const text = document.createElementNS(svgNS, 'text');
            text.setAttribute('x', cx);
            text.setAttribute('y', cy + 1);
            text.setAttribute('text-anchor', 'middle');
            text.setAttribute('dominant-baseline', 'central');
            text.setAttribute('fill', '#888');
            text.setAttribute('font-size', '14');
            text.setAttribute('font-family', 'Courier New, monospace');
            text.setAttribute('font-weight', 'bold');
            text.textContent = 'A';
            g.appendChild(text);

            svg.appendChild(g);
            rowCircles.push({ bg: bgCircle, arc, text, cx, cy });
        }
        bombeCircles.push(rowCircles);
    }

    menuDiagram.appendChild(svg);
}

function startBombeAnim() {
    bombeAnimRunning = true;
    let frame = 0;
    function animate() {
        if (!bombeAnimRunning) return;
        frame++;
        for (let row = 0; row < bombeCircles.length; row++) {
            for (let col = 0; col < bombeCircles[row].length; col++) {
                const c = bombeCircles[row][col];
                const offset = parseFloat(c.arc.dataset.baseOffset);
                const angle = (frame * (1.5 + row * 0.3 + col * 0.5) + offset) % 360;
                c.arc.setAttribute('transform', `rotate(${angle} ${c.cx} ${c.cy})`);
                c.arc.setAttribute('stroke', '#ffcc00');
                c.arc.setAttribute('opacity', '0.6');
                c.bg.setAttribute('stroke', '#555');
                c.text.setAttribute('fill', '#888');
            }
        }
        bombeAnimFrameId = requestAnimationFrame(animate);
    }
    animate();
}

function stopBombeAnim() {
    bombeAnimRunning = false;
    if (bombeAnimFrameId) {
        cancelAnimationFrame(bombeAnimFrameId);
        bombeAnimFrameId = null;
    }
}

function updateBombeAnimLetters(pos) {
    const [p1, p2, p3] = pos;
    for (let row = 0; row < bombeCircles.length; row++) {
        for (let col = 0; col < bombeCircles[row].length; col++) {
            const c = bombeCircles[row][col];
            const baseIdx = [p1, p2, p3][col];
            const letterIdx = (baseIdx + row * 3 + col) % 26;
            c.text.textContent = toChar(letterIdx);
        }
    }
}

function setBombeAnimSuccess() {
    for (let row = 0; row < bombeCircles.length; row++) {
        for (let col = 0; col < bombeCircles[row].length; col++) {
            const c = bombeCircles[row][col];
            c.bg.setAttribute('stroke', '#00ff00');
            c.arc.setAttribute('stroke', '#00ff00');
            c.arc.setAttribute('opacity', '1');
            c.text.setAttribute('fill', '#00ff00');
        }
    }
}

function setBombeAnimFail() {
    for (let row = 0; row < bombeCircles.length; row++) {
        for (let col = 0; col < bombeCircles[row].length; col++) {
            const c = bombeCircles[row][col];
            c.bg.setAttribute('stroke', '#ff0000');
            c.arc.setAttribute('stroke', '#ff0000');
            c.arc.setAttribute('opacity', '0.8');
            c.text.setAttribute('fill', '#ff0000');
        }
    }
}

initBombeAnimation();

const importBtn = document.getElementById('import-from-enigma');
importBtn.addEventListener('click', () => {
    const plain = inputHistory.value.trim();
    const cipher = outputTape.value.trim();
    if (!plain || !cipher) {
        alert('请先在上方恩尼格玛机中输入明文并加密！');
        return;
    }
    document.getElementById('crib-plaintext').value = plain;
    document.getElementById('crib-ciphertext').value = cipher;
    importBtn.textContent = '✓ 已导入';
    importBtn.style.background = '#2e7d32';
    setTimeout(() => {
        importBtn.textContent = '↓ 从恩尼格玛机导入';
        importBtn.style.background = '';
    }, 1500);
});

const startBombeBtn = document.getElementById('start-bombe');

startBombeBtn.addEventListener('mousedown', () => {
    startBombeBtn.style.transform = "scale(0.95)";
});
startBombeBtn.addEventListener('mouseup', () => {
    startBombeBtn.style.transform = "scale(1)";
});

startBombeBtn.addEventListener('click', () => {
    const ciphertext = document.getElementById('crib-ciphertext').value.toUpperCase().replace(/\s+/g, '');
    const crib = document.getElementById('crib-plaintext').value.toUpperCase().replace(/\s+/g, '');

    if (ciphertext.length === 0 || crib.length === 0) {
        alert("请输入密文和猜测明文！");
        return;
    }

    if (ciphertext.length !== crib.length) {
        alert("错误：密文和猜测明文的长度必须一致！");
        return;
    }

    startBombeBtn.disabled = true;
    startBombeBtn.textContent = "破解中...";
    startBombeBtn.style.backgroundColor = "#555";

    initBombeAnimation();
    startBombeAnim();

    bombeState.textContent = "运行中 (RUNNING)...";
    bombeState.style.color = "#ffcc00";
    scanningStatus.textContent = "正在快速遍历所有可能的转子位置...";

    document.querySelectorAll('.drum-icon').forEach(d => {
        d.style.borderColor = "#555";
        d.style.color = "#666";
        d.style.boxShadow = "none";
        d.style.backgroundColor = "#111";
    });

    bombe.start(
        ciphertext,
        crib,
        (pos) => {
            const [p1, p2, p3] = pos;
            const drums = document.querySelectorAll('.drum-icon');
            drums[0].textContent = toChar(p1);
            drums[1].textContent = toChar(p2);
            drums[2].textContent = toChar(p3);

            scanningStatus.textContent = `正在检查组合: [${toChar(p1)}] [${toChar(p2)}] [${toChar(p3)}]`;
            scanningStatus.style.color = "var(--accent-color)";

            drums.forEach(d => d.classList.toggle('active', Math.random() > 0.5));

            updateBombeAnimLetters(pos);
        },
        (sol) => {
            const drums = document.querySelectorAll('.drum-icon');
            drums.forEach(d => {
                d.style.borderColor = "#00ff00";
                d.style.color = "#00ff00";
                d.style.boxShadow = "0 0 20px #00ff00";
            });
            drums[0].textContent = sol[0];
            drums[1].textContent = sol[1];
            drums[2].textContent = sol[2];

            let matchInfo = '';
            if (enigmaInitialKey) {
                const isMatch = sol === enigmaInitialKey;
                matchInfo = isMatch
                    ? `<br><span style="font-size:0.9em;color:#00ff00;">✓ 与恩尼格玛机密钥 [${enigmaInitialKey}] 完全一致！</span>`
                    : `<br><span style="font-size:0.9em;color:#ffcc00;">恩尼格玛机密钥: [${enigmaInitialKey}]</span>`;
            }

            scanningStatus.innerHTML = `<span style="font-size:1.1em;">破解成功！密钥: <strong style="color:#00ff00;font-size:1.3em;">${sol}</strong></span>${matchInfo}`;
            scanningStatus.style.color = "#00ff00";

            stopBombeAnim();
            setBombeAnimSuccess();
        },
        () => {
            startBombeBtn.disabled = false;
            startBombeBtn.textContent = "开始破解 (START)";
            startBombeBtn.style.backgroundColor = "#d32f2f";

            bombeState.textContent = "已停止 (STOPPED)";
            bombeState.style.color = "#aaa";
            document.querySelectorAll('.drum-icon').forEach(d => {
                d.classList.remove('active');
            });

            if (bombe.candidates.length === 0) {
                scanningStatus.textContent = "未找到匹配 (请检查输入)";
                scanningStatus.style.color = "#ff0000";
                stopBombeAnim();
                setBombeAnimFail();
            } else {
                stopBombeAnim();
            }
        }
    );
});

// Initial Render
updateRotorUI();
