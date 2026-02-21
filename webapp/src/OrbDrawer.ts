export const updateOrb = (
    canvas: HTMLCanvasElement,
    ctx: CanvasRenderingContext2D,
    particles: any[],
    time: number,
    isSpeaking: boolean,
    isRecording: boolean
) => {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const centerX = canvas.width / 2;
    const centerY = canvas.height / 2;
    const baseRadius = canvas.width / 4;

    // React based on state
    let pulseFactor = 1;
    let rotationSpeed = 0.001;
    let colorAlpha = 0.5;

    if (isSpeaking) {
        pulseFactor = 1 + Math.sin(time * 0.01) * 0.15;
        rotationSpeed = 0.005;
        colorAlpha = 0.9;
    } else if (isRecording) {
        pulseFactor = 1 + Math.sin(time * 0.005) * 0.05;
        rotationSpeed = 0.002;
        colorAlpha = 0.7; // slightly more active when listening
    }

    const currentRadius = baseRadius * pulseFactor;

    // Outer glow ring
    const gradient = ctx.createRadialGradient(
        centerX, centerY, currentRadius * 0.8,
        centerX, centerY, currentRadius * 1.8
    );

    // Choose glow color based on state
    let r = 8, g = 10, b = 255;
    if (isRecording) {
        r = 255; g = 10; b = 8; // deeper red/pink
    } else if (isSpeaking) {
        r = 10; g = 255; b = 200; // cyan/teal
    }

    gradient.addColorStop(0, `rgba(${r}, ${g}, ${b}, 0)`);
    gradient.addColorStop(0.3, `rgba(${r}, ${g}, ${b}, ${0.15 * colorAlpha})`);
    gradient.addColorStop(0.5, `rgba(${r}, ${g}, ${b}, ${0.4 * colorAlpha})`);
    gradient.addColorStop(0.8, `rgba(${r}, ${g}, ${b}, ${0.1 * colorAlpha})`);
    gradient.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);

    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(centerX, centerY, currentRadius * 2, 0, Math.PI * 2);
    ctx.fill();


    // Particles inside the sphere
    particles.forEach(p => {
        p.angle += p.speed * rotationSpeed * (isSpeaking ? 3 : 1);

        // Convert polar to cartesian
        const x = centerX + Math.cos(p.angle) * Math.sin(p.phi) * p.distance * pulseFactor;
        const y = centerY + Math.sin(p.angle) * Math.sin(p.phi) * p.distance * pulseFactor;

        ctx.fillStyle = `rgba(0, 150, 255, ${p.alpha * (isSpeaking ? 1 : 0.6)})`;
        ctx.beginPath();
        ctx.arc(x, y, p.size, 0, Math.PI * 2);
        ctx.fill();
    });
};

export const initParticles = (count: number, maxRadius: number) => {
    const particles = [];
    for (let i = 0; i < count; i++) {
        particles.push({
            angle: Math.random() * Math.PI * 2,
            phi: Math.acos((Math.random() * 2) - 1),
            distance: Math.random() * maxRadius * 0.9,
            size: Math.random() * 1.5 + 0.5,
            speed: (Math.random() - 0.5) * 2,
            alpha: Math.random() * 0.5 + 0.1
        });
    }
    return particles;
};
