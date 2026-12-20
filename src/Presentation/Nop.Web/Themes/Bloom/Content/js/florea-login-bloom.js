(() => {
    const scene = document.getElementById('florea-login-bloom');
    if (!scene) return;

    const rose = scene.querySelector('.florea-login__bloom-rose');
    const firstFrame = rose && rose.querySelector('.rose-frame');
    if (!rose || !firstFrame) return;


    const frames = [
        '/images/floraste/login/rose-bloom-frame-01.png',
        '/images/floraste/login/rose-bloom-frame-02.png',
        '/images/floraste/login/rose-bloom-frame-03.png',
        '/images/floraste/login/rose-bloom-frame-04.png',
        '/images/floraste/login/rose-bloom-frame-05.png',
        '/images/floraste/login/rose-bloom-frame-06.png',
        '/images/floraste/login/rose-bloom-frame-07.png',
        '/images/floraste/login/rose-bloom-frame-08.png'
    ];
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (reducedMotion) {
        firstFrame.src = frames[frames.length - 1];
        return;
    }

    const preload = frames.map((url) => {
        const image = new Image();
        image.src = url;
        return new Promise((resolve) => {
            if (image.complete) resolve();
            else {
                image.onload = resolve;
                image.onerror = resolve;
            }
        });
    });

    Promise.all(preload).then(() => {
        if (!scene.isConnected) return;
        const nextFrame = document.createElement('img');
        nextFrame.className = 'rose-frame rose-frame--alternate';
        nextFrame.alt = '';
        nextFrame.draggable = false;
        rose.append(nextFrame);

        let visibleFrame = firstFrame;
        let hiddenFrame = nextFrame;
        let frameIndex = 0;
        rose.classList.add('is-opening');
        scene.classList.add('is-falling');

        const bloomTimer = window.setInterval(() => {
            frameIndex += 1;
            if (frameIndex >= frames.length) {
                window.clearInterval(bloomTimer);
                return;
            }
            hiddenFrame.src = frames[frameIndex];
            hiddenFrame.classList.add('is-active');
            visibleFrame.classList.remove('is-active');
            const previous = visibleFrame;
            visibleFrame = hiddenFrame;
            hiddenFrame = previous;
        }, 720);

        window.addEventListener('pagehide', () => {
            window.clearInterval(bloomTimer);
        }, { once: true });
    });
})();