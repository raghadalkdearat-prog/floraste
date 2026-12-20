(() => {
    const stage = document.querySelector('.batla-hero__stage');
    const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
    if (!stage || !Element.prototype.animate || reducedMotion.matches) return;

    const bouquet = stage.querySelector('.batla-hero__bouquet');
    const textures = [stage.dataset.petalUrl, stage.dataset.stemUrl, stage.dataset.ribbonUrl].map(url => {
        const image = new Image();
        image.src = url;
        return image;
    });
    const temporary = [];
    const motion = { fill: 'both', easing: 'cubic-bezier(.25,.65,.35,1)' };

    function layer(texture, className, width) {
        const image = texture.cloneNode();
        image.className = className;
        image.alt = '';
        image.setAttribute('aria-hidden', 'true');
        image.style.width = width + 'px';
        stage.append(image);
        temporary.push(image);
        return image;
    }

    const place = (x, y, rotation = 0, scale = 1) =>
        `translate3d(${x}px,${y}px,0) translate(-50%,-50%) rotate(${rotation}deg) scale(${scale})`;

    async function play() {
        stage.classList.add('batla-hero__stage--assembling');
        try {
            await Promise.race([
                Promise.all([bouquet, ...textures].map(image => image.decode())),
                new Promise((_, reject) => setTimeout(reject, 4500))
            ]);
            const { width, height } = stage.getBoundingClientRect();
            if (!width || !height || document.hidden) return;
            const [petal, stem, ribbon] = textures;
            const stemWidth = Math.min(width * .26, height * .28, 168);
            const flowers = [
                { x: .19, y: .49, initial: -13, final: -22 },
                { x: .35, y: .43, initial: -5, final: -12 },
                { x: .51, y: .48, initial: 3, final: 0 },
                { x: .67, y: .43, initial: 8, final: 13 },
                { x: .81, y: .50, initial: 16, final: 23 }
            ];

            flowers.forEach((flower, index) => {
                const x = width * flower.x;
                const y = height * flower.y;
                for (let leaf = 0; leaf < 6; leaf++) {
                    const drift = (leaf - 2.5) * width * .045;
                    const spin = (leaf % 2 === 0 ? 1 : -1) * (75 + leaf * 24);
                    const drop = layer(petal, 'batla-hero__petal', 17 + (leaf % 4) * 8);
                    drop.animate([
                        { opacity: 0, transform: place(x + drift, -35, 0) },
                        { opacity: .94, transform: place(x - drift * .5, height * .17, spin * .56), offset: .36 },
                        { opacity: .82, transform: place(x + drift * .3, y - height * .15, spin), offset: .83 },
                        { opacity: 0, transform: place(x, y - height * .17, spin + 35, .28) }
                    ], { ...motion, duration: 1470 + leaf * 62, delay: index * 72 + leaf * 61 });
                }

                const rose = layer(stem, 'batla-hero__stem', stemWidth);
                const start = place(x, y, flower.initial);
                const end = place(width * .5 + (index - 2) * stemWidth * .24, height * (.50 + Math.abs(index - 2) * .015), flower.final, .97);
                rose.style.filter = `hue-rotate(${(index - 2) * 3}deg) brightness(${.93 + index * .03})`;
                rose.animate([
                    { opacity: 0, transform: place(x, y + 12, flower.initial, .82) },
                    { opacity: 1, transform: start, offset: .23 },
                    { opacity: 1, transform: start, offset: .42 },
                    { opacity: 1, transform: end, offset: .81 },
                    { opacity: 1, transform: end, offset: .88 },
                    { opacity: 0, transform: end }
                ], { ...motion, duration: 3460, delay: 1530 + index * 87 });
            });

            const silk = layer(ribbon, 'batla-hero__ribbon', Math.min(width * .72, 510));
            silk.animate([
                { opacity: 0, transform: place(width * 1.13, height * .65, -18) },
                { opacity: 1, transform: place(width * .73, height * .64, -12), offset: .23 },
                { opacity: .85, transform: place(width * .42, height * .72, 13, .85) + ' rotateY(58deg)', offset: .52 },
                { opacity: 1, transform: place(width * .51, height * .69, -4, .57), offset: .76 },
                { opacity: 0, transform: place(width * .5, height * .67, 0, .22) }
            ], { ...motion, duration: 1280, delay: 3920 });

            await bouquet.animate([
                { opacity: 0, transform: 'scale(.97) translateY(4px)' },
                { opacity: 1, transform: 'scale(1) translateY(0)' }
            ], { ...motion, duration: 950, delay: 4430 }).finished;
        } catch {
            // If a source image fails, leave the final bouquet visible.
        } finally {
            temporary.forEach(element => element.remove());
            stage.classList.remove('batla-hero__stage--assembling');
            bouquet.getAnimations().forEach(animation => animation.cancel());
        }
    }

    play();
})();
