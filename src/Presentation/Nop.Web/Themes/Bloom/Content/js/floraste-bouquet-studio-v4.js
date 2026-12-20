(() => {
    const studio = document.querySelector('[data-bouquet-studio]');
    const form = studio?.closest('form');
    if (!form) return;

    const arabic = studio.dataset.arabic === 'true';
    const t = (ar, en) => arabic ? ar : en;
    const button = studio.querySelector('[data-bouquet-generate]');
    const status = studio.querySelector('[data-bouquet-status]');
    const empty = studio.querySelector('[data-bouquet-empty]');
    const art = studio.querySelector('[data-bouquet-art]');
    const photo = studio.querySelector('[data-bouquet-photo]');
    const summary = studio.querySelector('[data-bouquet-summary]');
    let pending = false;
    let currentKey;
    let generatedKey;


    const sheets = new Map();
    const cutouts = new Map();

    function transparentTile(swatch, file, rows) {
        const column = Math.round(parseFloat(swatch.style.getPropertyValue('--swatch-x')) / 25);
        const row = Math.round(parseFloat(swatch.style.getPropertyValue('--swatch-y')) / 100);
        const key = [file, column, row].join(':');
        if (!cutouts.has(key)) {
            if (!sheets.has(file)) {
                const image = new Image();
                image.src = '/images/florea/bouquet-builder/' + file + '.png';
                sheets.set(file, image.decode().then(() => image));
            }

            cutouts.set(key, sheets.get(file).then(image => {
                const canvas = document.createElement('canvas');
                const width = canvas.width = 150;
                const height = canvas.height = rows === 1 ? 220 : 150;
                const context = canvas.getContext('2d');
                const tileWidth = image.width / 5;
                const tileHeight = image.height / rows;
                context.drawImage(image, column * tileWidth + 2, row * tileHeight + 2,
                    tileWidth - 4, tileHeight - 4, 0, 0, width, height);
                const pixels = context.getImageData(0, 0, width, height);
                const data = pixels.data;
                const visited = new Uint8Array(width * height);
                const queue = [];
                const samples = [0, width - 1, width * (height - 1), width * height - 1].map(index =>
                    [data[index * 4], data[index * 4 + 1], data[index * 4 + 2]]);
                const add = index => {
                    if (visited[index]) return;
                    visited[index] = 1;
                    const p = index * 4;
                    const distance = Math.min(...samples.map(([r, g, b]) =>
                        Math.hypot(data[p] - r, data[p + 1] - g, data[p + 2] - b)));
                    // Dark paper has a soft beige cast shadow baked into the swatch.
                    const whiteFlower = file === 'flowers-extended' &&
                        ((row === 0 && (column === 1 || column === 2)) || (row === 1 && column === 4));
                    // Preserve pale petals and only remove the warm, near-uniform backdrop.
                    if (whiteFlower && data[p] - data[p + 2] < 17) return;
                    const sage = file === 'wrapping' && row === 1 && column === 1;
                    const charcoal = file === 'wrapping' && row === 1 && column === 3;
                    // The sage swatch has a warm shadow outside the green paper silhouette.
                    if (sage && data[p] - data[p + 1] < 7) return;
                    const threshold = whiteFlower ? 11 : sage || charcoal ? 105 : 31;
                    if (distance > threshold) return;
                    data[p + 3] = 0;
                    queue.push(index);
                };
                for (let x = 0; x < width; x++) {
                    add(x);
                    add((height - 1) * width + x);
                }
                for (let y = 0; y < height; y++) {
                    add(y * width);
                    add(y * width + width - 1);
                }
                for (let i = 0; i < queue.length; i++) {
                    const index = queue[i];
                    if (index % width > 0) add(index - 1);
                    if (index % width < width - 1) add(index + 1);
                    if (index >= width) add(index - width);
                    if (index < width * (height - 1)) add(index + width);
                }
                context.putImageData(pixels, 0, 0);
                return canvas.toDataURL('image/png');
            }));
        }
        return cutouts.get(key);
    }

    function selected(group) {
        return Array.from(form.querySelectorAll('[data-bouquet-swatches="' + group + '"] li'))
            .filter(row => row.querySelector(':checked'))
            .map(row => ({
                name: row.dataset.bouquetName,
                count: Number(row.querySelector('.qty-box input')?.value ?? 1),
                swatch: row.querySelector('.bouquet-option__image')
            }));
    }

    async function buildReferenceImage() {
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 896;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#f4e3db';
        ctx.fillRect(0, 0, 896, 896);
        const flowers = selected('flowers');
        const wrap = selected('wrapping')[0];
        const ribbon = selected('ribbons')[0];
        const imageFor = async (choice, file, rows) => {
            const url = await transparentTile(choice.swatch, file, rows);
            const image = new Image();
            image.src = url;
            await image.decode();
            return image;
        };
        // Give even a one-stem selection enough visual mass to read as a bouquet.
        const stems = [];
        for (let layer = 0; layer < 7 && stems.length < 18; layer++) {
            for (const flower of flowers) {
                if (layer < Math.min(Math.max(flower.count, 5), 7)) stems.push(flower);
                if (stems.length === 18) break;
            }
        }
        const positions = [
            [448, 100], [348, 125], [548, 125], [280, 180], [398, 180],
            [498, 180], [615, 180], [328, 235], [448, 230], [568, 235],
            [260, 265], [635, 265], [370, 280], [525, 280], [310, 310],
            [590, 310], [445, 315], [445, 160]
        ];
        for (let i = 0; i < stems.length; i++) {
            const flower = stems[i];
            const extended = flower.swatch.classList.contains('bouquet-option__image--extended');
            const image = await imageFor(flower, extended ? 'flowers-extended' : 'flowers', extended ? 2 : 1);
            const [x, y] = positions[i];
            ctx.save();
            ctx.translate(x, y);
            ctx.rotate((x - 448) / 850);
            const width = i < 7 ? 160 : 145;
            ctx.drawImage(image, -width / 2, 0, width, extended ? 270 : 290);
            ctx.restore();
        }
        if (wrap) {
            const image = await imageFor(wrap, 'wrapping', 2);
            ctx.save();
            ctx.beginPath();
            ctx.moveTo(245, 360);
            ctx.lineTo(675, 360);
            ctx.lineTo(545, 805);
            ctx.lineTo(390, 805);
            ctx.closePath();
            ctx.clip();
            ctx.drawImage(image, 220, 345, 470, 475);
            ctx.restore();
        }
        if (ribbon) {
            const image = await imageFor(ribbon, 'ribbons', 2);
            ctx.drawImage(image, 357, 595, 185, 185);
        }
        return canvas.toDataURL('image/png');
    }

    function render() {
        const flowers = selected('flowers');
        const wrapping = selected('wrapping')[0];
        const ribbon = selected('ribbons')[0];
        const selection = {
            flowers: flowers.map(({ name, count }) => ({ name, count })),
            wrapping: wrapping?.name,
            ribbon: ribbon?.name
        };
        const key = JSON.stringify(selection);
        if (key !== currentKey) {
            currentKey = key;

            photo.hidden = generatedKey !== key;
            art.hidden = !photo.hidden;
            status.textContent = photo.hidden ? '' : t('تصوّر تقريبي لباقتك.', 'Illustrative preview of your bouquet.');
            empty.hidden = flowers.length > 0;
            art.replaceChildren();

            const stems = [];
            for (const flower of flowers) {
                const count = Number.isInteger(flower.count) && flower.count > 0 ? flower.count : 1;
                for (let i = 0; i < Math.min(count, 12); i++) stems.push(flower);
            }
            const visible = Math.min(stems.length, 22);
            for (let i = 0; i < visible; i++) {
                const flower = stems[Math.floor(i * stems.length / visible)];
                const tile = flower.swatch?.cloneNode();
                if (!tile) continue;
                const position = visible === 1 ? .5 : i / (visible - 1);
                tile.classList.add('bouquet-studio__stem');
                tile.style.left = (18 + position * 64) + '%';
                tile.style.top = (11 + Math.abs(position - .5) * 30 + (i % 3) * 7) + '%';
                tile.style.rotate = ((position - .5) * 48) + 'deg';
                art.append(tile);
                const extended = tile.classList.contains('bouquet-option__image--extended');
                const flowerTile = tile.classList.contains('bouquet-studio__stem');
                const sheet = flowerTile ? (extended ? 'flowers-extended' : 'flowers')
                    : (tile.classList.contains('bouquet-studio__wrap') ? 'wrapping' : 'ribbons');
                transparentTile(tile, sheet, flowerTile && !extended ? 1 : 2).then(url => {
                    tile.style.backgroundImage = 'url(' + url + ')';
                    tile.style.backgroundSize = 'contain';
                    tile.style.backgroundPosition = 'center';
                    tile.style.backgroundRepeat = 'no-repeat';
                }).catch(() => {});
            }
            for (const [kind, choice] of [['wrap', wrapping], ['ribbon', ribbon]]) {
                if (!flowers.length || !choice?.swatch) continue;
                const tile = choice.swatch.cloneNode();
                tile.classList.add('bouquet-studio__' + kind);
                const column = Math.round(parseFloat(tile.style.getPropertyValue('--swatch-x')) / 25);
                const row = Math.round(parseFloat(tile.style.getPropertyValue('--swatch-y')) / 100);
                const index = row * 5 + column;
                if (kind === 'wrap') {
                    const tips = [64, 65, 65, 65, 65, 65, 65, 67, 65.5, 65];
                    const edges = [90, 90, 92, 91, 90, 91, 90, 92, 92, 92];
                    const tip = tips[index] ?? 65;
                    const edge = edges[index] ?? 92;
                    tile.style.clipPath = 'polygon(12% 27%, 13% 25%, 23% 19%, 43% 10%, 60% 4%, ' +
                        tip + '% 3%, ' + (tip + 1.5) + '% 4%, ' + (tip + 5) + '% 16.5%, ' +
                        edge + '% 19%, ' + edge + '% 20%, 62% 89.5%, 48% 96%, 43% 97%, 39% 95%)';
                } else {
                    // The ribbon sprites share the same bow silhouette. Preserve light fabric and remove its cast shadow.
                    tile.style.height = '22%';
                    tile.style.top = '65.5%';
                    tile.style.borderRadius = '0';
                    tile.style.clipPath = 'polygon(10% 39%, 13% 31%, 18% 20%, 20% 19%, 27% 20%, 34% 23%, 41% 28%, 46% 34%, ' +
                        '50% 35%, 55% 34%, 60% 29%, 67% 24%, 75% 21%, 81% 19%, 84% 19%, 88% 26%, 91% 34%, 92% 40%, ' +
                        '90% 43%, 85% 46%, 78% 48%, 70% 48%, 64% 46%, 70% 50%, 77% 56%, 91% 72%, 81% 72%, 75% 86%, ' +
                        '64% 71%, 57% 61%, 54% 54%, 54% 49%, 50% 49%, 46% 49%, 45% 54%, 42% 61%, 35% 71%, 26% 86%, ' +
                        '20% 72%, 10% 72%, 23% 56%, 30% 50%, 36% 46%, 29% 48%, 21% 48%, 15% 46%, 11% 43%)';
                }
                art.append(tile);
            }
            summary.textContent = [...flowers.map(({ name, count }) => count + ' × ' + name),
                wrapping?.name, ribbon?.name].filter(Boolean).join(' · ');
        }
        button.disabled = pending || generatedKey === key || !selection.flowers.length ||
            !wrapping || !ribbon || selection.flowers.some(({ count }) => !Number.isInteger(count) || count < 1 || count > 12);
        return selection;
    }

    button.addEventListener('click', async () => {
        const selection = render();
        if (button.disabled) return;
        const key = currentKey;
        pending = true;
        render();
        status.textContent = t('عم نولّد صورة باقتك…', 'Generating your bouquet photo…');
        const progressMessages = [
            t('عم نرتّب الزهور حسب اختياراتك…', 'Arranging your selected flowers…'),
            t('عم نضبط الغلاف والشريط…', 'Matching your wrapping and ribbon…'),
            t('عم نجهّز الصورة النهائية…', 'Finishing your bouquet photo…')
        ];
        let progressIndex = 0;
        const progressTimer = window.setInterval(() => {
            if (currentKey === key && pending) {
                progressIndex = Math.min(progressIndex + 1, progressMessages.length - 1);
                status.textContent = progressMessages[progressIndex];
            }
        }, 12000);
        try {
            selection.referenceImage = await buildReferenceImage();
            const token = form.querySelector('input[name="__RequestVerificationToken"]')?.value;
            const response = await fetch(studio.dataset.previewUrl, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', RequestVerificationToken: token ?? '' },
                body: JSON.stringify(selection)
            });
            const result = await response.json().catch(() => ({}));
            if (currentKey !== key) return;
            if (response.status === 404) {
                status.textContent = t('خدمة توليد الصور مش متاحة على النسخة المشغّلة. المعاينة الفورية متاحة.',
                    'Photo generation is unavailable on the running site. The live preview is available.');
                return;
            }
            if (!response.ok || !result.image) {
                status.textContent = result.code === 'local_unavailable'
                    ? t('شغّلي ComfyUI على الجهاز لتوليد الصورة. المعاينة الفورية متاحة.', 'Start local ComfyUI to generate photos. The live preview is available.')
                    : t('تعذّر توليد الصورة. جرّبي بعد شوي.', 'Could not generate the photo. Please try again shortly.') +
                        ' (' + (result.code || response.status) + ')';
                return;
            }
            photo.src = 'data:' + (result.mime === 'image/png' ? 'image/png' : 'image/jpeg') + ';base64,' + result.image;
            generatedKey = key;
            photo.hidden = false;
            art.hidden = true;
            status.textContent = t('تصوّر تقريبي لباقتك.', 'Illustrative preview of your bouquet.');
        } catch {
            if (currentKey === key) status.textContent = t('تعذّر الاتصال. جرّبي مرة ثانية.', 'Could not connect. Please try again.');
        } finally {
            window.clearInterval(progressTimer);
            pending = false;
            render();
        }
    });

    form.addEventListener('change', render);
    form.addEventListener('input', render);
    render();
})();
