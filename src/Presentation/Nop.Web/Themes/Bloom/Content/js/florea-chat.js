(() => {
    const chat = document.querySelector('#florea-chat');
    if (!chat) return;

    const arabic = chat.dataset.language === 'ar';
    const say = (ar, en) => arabic ? ar : en;
    const form = chat.querySelector('form');
    const input = form.elements.request;
    const log = chat.querySelector('[role="log"]');
    const send = form.querySelector('button');
    const photoInput = chat.querySelector('input[type=file]');
    const cheapIntent = /أرخص|ارخص|أقل\s+سعر|اقل\s+سعر|cheapest|lowest[ -]priced?|least expensive|most affordable/iu;
    const money = new Intl.NumberFormat(arabic ? 'ar-JO' : 'en-JO', {
        style: 'currency', currency: 'JOD', currencyDisplay: 'code',
        minimumFractionDigits: 2, maximumFractionDigits: 2
    });
    const categories = [
        /باقات|باق[ةه]|بوكيه|بوكيهات|bouquets?/iu,
        /هدايا|هدي[ةه]|gifts?/iu,
        /نبت[ةه]|نباتات|نبات|زرع|مزروع[ةه]?|houseplants?|\bplants?\b/iu,
        /اصيص|أصيص|اصص|أصص|planters?|\bpots?\b/iu
    ];
    const storeTopics = [
        [/توصيل|شحن|استرجاع|ارجاع|إرجاع|shipping|deliver(?:y|ies)|returns?|refund/iu,
            'shipping', say('تفاصيل التوصيل والإرجاع موجودة في سياسة المتجر.', 'See the store policy for delivery and returns.'), say('سياسة الشحن والإرجاع', 'Shipping and returns')],
        [/بايبال|باي بال|paypal|طرق الدفع|payment methods?|checkout|الدفع/iu,
            'contact', say('الأسعار في فلوراست بالدينار الأردني. عند اختيار PayPal يظهر المبلغ بالدولار قبل التأكيد.', 'Floraste lists prices in Jordanian dinars. PayPal shows the USD amount before confirmation.'), say('تواصل معنا', 'Contact us')],
        [/تواصل|هاتف|رقمكم|contact|phone|support|email/iu,
            'contact', say('استخدمي صفحة التواصل لإرسال سؤالك للمتجر.', 'Use the contact page to reach the store.'), say('تواصل معنا', 'Contact us')],
        [/تتبع|وين طلبي|وين الطلب|حالة الطلب|طلباتي|track|order status|my orders/iu,
            'orders', say('بتقدري تشوفي حالة طلبك من حسابك في المتجر.', 'You can find your order status in your store account.'), say('طلباتي', 'My orders')],
        [/خصوصي|privacy/iu, 'privacy', say('تفاصيل استخدام البيانات في سياسة الخصوصية.', 'See the privacy policy for details about how data is used.'), say('سياسة الخصوصية', 'Privacy policy')],
        [/الشروط|terms/iu, 'terms', say('شروط استخدام المتجر موجودة هون.', 'Read the store terms here.'), say('شروط الاستخدام', 'Terms of use')],
        [/عن فلوراست|مين انتو|about flor|about us/iu,
            'about', say('فلوراست متجر باقات وهدايا بالزهور ونباتات وأصص.', 'Floraste offers bouquets, floral gifts, live plants and planters.'), say('عن فلوراست', 'About Floraste')]
    ];

    function append(tag, message, className) {
        const element = document.createElement(tag);
        element.textContent = message;
        if (className) element.className = className;
        log.append(element);
        log.scrollTop = log.scrollHeight;
        return element;
    }

    function link(url, title) {
        const result = document.createElement('a');
        result.href = url;
        result.textContent = title;
        return result;
    }

    function addAction(url, title, successText) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'button-2';
        button.textContent = title;
        button.addEventListener('click', () => {
            if (typeof AjaxCart === 'undefined') {
                append('p', say('افتحي صفحة المنتج لإضافته.', 'Open the product page to add this item.'));
                return;
            }
            AjaxCart.addproducttocart_catalog(url, response => {
                if (response.success === true) button.textContent = successText;
            });
        });
        return button;
    }

    function renderProducts(products) {
        const list = append('ul', '', 'florea-chat__products');
        for (const product of products) {
            const item = document.createElement('li');
            const card = link(product.url, '');
            if (product.imageUrl) {
                const image = new Image(64, 64);
                image.src = product.imageUrl;
                image.alt = '';
                image.loading = 'lazy';
                card.append(image);
            }
            const details = document.createElement('span');
            const name = document.createElement('strong');
            name.textContent = product.name;
            const price = document.createElement('span');
            price.textContent = product.formattedPrice || money.format(product.price);
            details.append(name, price);
            card.append(details);
            item.append(card);
            const actions = document.createElement('div');
            actions.className = 'florea-chat__actions';
            if (product.cartUrl) actions.append(addAction(product.cartUrl, say('إضافة للسلة', 'Add to cart'), say('أُضيف للسلة', 'Added to cart')));
            if (product.wishlistUrl) actions.append(addAction(product.wishlistUrl, say('إضافة للمفضلة', 'Add to wishlist'), say('أُضيف للمفضلة', 'Added to wishlist')));
            if (actions.childElementCount) item.append(actions);
            list.append(item);
        }
        log.scrollTop = log.scrollHeight;
    }

    // Compare foreground colors, framing and edge detail without sending the visitor’s photo anywhere.
    async function imageFeatures(source) {
        const image = new Image();
        image.src = source;
        await image.decode();

        const size = 32;
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = size;
        const context = canvas.getContext('2d', { willReadFrequently: true });
        const square = Math.min(image.naturalWidth, image.naturalHeight);
        context.fillStyle = '#fff';
        context.fillRect(0, 0, size, size);
        context.drawImage(image, (image.naturalWidth - square) / 2, (image.naturalHeight - square) / 2, square, square, 0, 0, size, size);
        const data = context.getImageData(0, 0, size, size).data;
        const colors = new Float32Array(24);
        const detail = new Float32Array(16);
        let totalWeight = 0;

        for (let y = 0; y < size; y++) {
            for (let x = 0; x < size; x++) {
                const offset = (y * size + x) * 4;
                const [r, g, b] = [data[offset], data[offset + 1], data[offset + 2]];
                const maximum = Math.max(r, g, b);
                const minimum = Math.min(r, g, b);
                const spread = maximum - minimum;
                const weight = (1 - Math.hypot(x - 15.5, y - 15.5) / 24) * (0.25 + spread / 255);
                const rawHue = spread === 0 ? 0 : maximum === r ? (g - b) / spread :
                    maximum === g ? 2 + (b - r) / spread : 4 + (r - g) / spread;
                const hue = Math.floor(((rawHue + 6) % 6) * 3);
                const bucket = spread < 26 ? 18 + Math.min(5, Math.floor(maximum / 43)) : hue;
                colors[bucket] += weight;
                totalWeight += weight;
                if (x > 0) {
                    const cell = Math.floor(y / 8) * 4 + Math.floor(x / 8);
                    detail[cell] += (Math.abs(r - data[offset - 4]) + Math.abs(g - data[offset - 3]) +
                        Math.abs(b - data[offset - 2])) / (3 * 255 * 64);
                }
            }
        }
        return {
            visual: [...colors.map(value => value / totalWeight), ...detail],
            pixels: new Uint8Array(data)
        };
    }

    let visualCatalog;
    async function loadVisualCatalog() {
        const response = await fetch(form.action + '?visual=true');
        if (!response.ok) throw new Error('Catalog request failed');
        const catalog = await response.json();
        const results = [];
        // Avoid starting every image download at the same time.
        for (let offset = 0; offset < catalog.length; offset += 8) {
            const batch = catalog.slice(offset, offset + 8).filter(product => product.imageUrl);
            const images = await Promise.allSettled(batch.map(async product =>
                ({ product, features: await imageFeatures(product.imageUrl) })));
            results.push(...images.filter(result => result.status === 'fulfilled').map(result => result.value));
        }
        return results;
    }

    photoInput.addEventListener('change', async () => {
        const file = photoInput.files[0];
        photoInput.value = '';
        if (!file || send.disabled) return;
        if (!/^image\/(jpeg|png|webp|avif)$/u.test(file.type) || file.size > 8 * 1024 * 1024) {
            append('p', say('اختاري صورة JPG أو PNG أو WebP أو AVIF بحجم حتى 8 ميغابايت.', 'Choose a JPG, PNG, WebP or AVIF image up to 8 MB.'));
            return;
        }

        send.disabled = photoInput.disabled = true;
        const source = URL.createObjectURL(file);
        const message = append('p', '', 'florea-chat__user florea-chat__photo-message');
        const preview = new Image();
        preview.alt = say('الصورة اللي بعثتيها', 'Your uploaded photo');
        preview.src = source;
        message.append(preview);
        log.scrollTop = log.scrollHeight;
        const waiting = append('p', say('عم بقارن الصورة مع منتجات المتجر…', 'Comparing the photo with store products…'));
        try {
            const features = await imageFeatures(source);
            visualCatalog ??= loadVisualCatalog().catch(error => {
                visualCatalog = undefined;
                throw error;
            });
            const matches = (await visualCatalog).map(({ product, features: candidate }) => {
                // Pixel distance distinguishes the same catalog photo from products with a similar palette.
                let pixelDistance = 0;
                for (let index = 0; index < features.pixels.length; index += 4) {
                    pixelDistance += Math.abs(features.pixels[index] - candidate.pixels[index]) +
                        Math.abs(features.pixels[index + 1] - candidate.pixels[index + 1]) +
                        Math.abs(features.pixels[index + 2] - candidate.pixels[index + 2]);
                }
                pixelDistance /= (features.pixels.length / 4) * 3 * 255;

                const visualDistance = features.visual.reduce((sum, value, index) =>
                    sum + Math.abs(value - candidate.visual[index]) * (index < 24 ? 1 : .6), 0);
                return { product, pixelDistance, visualDistance };
            });

            if (!matches.length) {
                append('p', say('ما لقيت صور منتجات للمقارنة.', 'No product photos were available for comparison.'));
                return;
            }

            const byPixels = [...matches].sort((a, b) => a.pixelDistance - b.pixelDistance);
            const [closest, next] = byPixels;
            if (closest.pixelDistance <= .035 &&
                (closest.pixelDistance <= .004 || !next || next.pixelDistance - closest.pixelDistance >= .012)) {
                append('p', say('لقيت المنتج المطابق للصورة.', 'I found the matching product.'));
                renderProducts([closest.product]);
                return;
            }

            const similar = matches.sort((a, b) =>
                (a.visualDistance + a.pixelDistance * .65) - (b.visualDistance + b.pixelDistance * .65)).slice(0, 5);
            append('p', say('هاي أقرب المنتجات بالصورة، حسب اللون وتفاصيل الشكل.', 'Here are the closest visual matches by color and shape detail.'));
            renderProducts(similar.map(match => match.product));
        } catch {
            append('p', say('ما قدرت أقارن الصورة. جرّبي صورة ثانية واضحة.', 'I couldn’t compare the photo. Try another clear image.'));
        } finally {
            URL.revokeObjectURL(source);
            waiting.remove();
            send.disabled = photoInput.disabled = false;
        }
    });

    chat.addEventListener('toggle', () => {
        if (chat.open) input.focus();
    });
    chat.addEventListener('keydown', event => {
        if (event.key === 'Escape') {
            chat.open = false;
            chat.querySelector('summary').focus();
        }
    });

    form.addEventListener('submit', async event => {
        event.preventDefault();
        const question = input.value.trim();
        if (!question || send.disabled) return;
        append('p', question, 'florea-chat__user');
        input.value = '';
        const topic = storeTopics.find(([pattern]) => pattern.test(question));
        if (topic) {
            const [, destination, message, title] = topic;
            append('p', message + ' ').append(link(chat.dataset[destination], title));
            return;
        }

        const normalized = question.replace(/[٠-٩۰-۹]/g, digit =>
            String(digit.charCodeAt(0) - (digit <= '٩' ? 0x660 : 0x6f0))).replace('٫', '.');
        const budget = normalized.match(/(?:تحت|لحد|اقل من|أقل من|بحدود|ميزانيتي|under|below|up to|budget(?: of)?)\s*(\d+(?:\.\d+)?)/iu);
        const terms = (budget ? normalized.replace(budget[0], '') : normalized).trim();
        const category = categories[3].test(terms) ? 3 :
            categories[2].test(terms) ? 2 :
            categories[1].test(terms) ? 1 :
            (categories[0].test(terms) || /ورد|ورود|زهور|\brose(?:s)?\b|\bflowers?\b/iu.test(terms)) ? 0 : -1;
        const cheapest = cheapIntent.test(terms);
        const allIntent = /(?:^|\s)(?:كل|الكل|جميع|كاف[ةه]|all|every)(?=\s|$)/iu.test(terms);
        const keywords = categories.reduce((value, pattern) => value.replace(pattern, ' '), terms.replace(cheapIntent, ' '))
            .replace(/(?:^|\s)(?:بدي|اريد|أريد|عندكم|ورجيني|اعطيني|أعطيني|ابحث|عن|من|اختار|اعرض|اعرضلي|كل|الكل|جميع|كاف[ةه]|متوفر[ةه]?|عندك|سعر|شو|ايش|إيش|ممكن|هات|what|is|your|suggest|show|me|find|a|an|the|some|please|all|every)(?=\s|$)/giu, ' ')
            .trim();
        const aliases = [
            [/\broses?\b/iu, 'ورد وردة ورود rose roses'],
            [/\bred\b/iu, 'أحمر'],
            [/\bwhite\b/iu, 'أبيض'],
            [/\bpink\b/iu, 'وردي'],
            [/\btulips?\b/iu, 'توليب'],
            [/\bcandles?\b/iu, 'شمعة شمع'],
            [/\bmonstera\b/iu, 'مونستيرا'],
            [/\bterracotta\b/iu, 'فخار فخاري']
        ];
        const related = aliases.filter(([pattern]) => pattern.test(keywords)).map(([, words]) => words);
        const request = [keywords || terms || normalized, ...related].join(' ').slice(0, 300);
        const params = new URLSearchParams({ request });
        if (category >= 0) params.set('category', category + 1);
        if (budget && Number(budget[1]) > 0) params.set('budget', budget[1]);
        if (cheapest) params.set('cheapest', 'true');
        if (allIntent && category >= 0) params.set('all', 'true');
        if ((allIntent && category >= 0) || (!keywords && (category >= 0 || budget || cheapest)) ||
            (cheapest && category === 0 && /^(ورد|زهور|flowers?)$/iu.test(keywords))) params.set('browse', 'true');

        send.disabled = photoInput.disabled = true;
        const waiting = append('p', say('عم بدوّر بمنتجات فلوراست…', 'Searching Floraste products…'));
        try {
            const response = await fetch(form.action + '?' + params);
            if (!response.ok) throw new Error('Catalog request failed');
            const products = await response.json();
            if (!products.length) {
                const search = new URL(chat.dataset.search, window.location.href);
                search.searchParams.set('q', keywords || terms || question);
                append('p', say('ما لقيت منتج مطابق. جرّبي اسم أو نوع المنتج، أو ', 'I found no matching products. Try a product name or category, or ')).append(
                    link(search.href, say('ابحثي بالمتجر', 'search the store')), ' · ', link(chat.dataset.contact, say('تواصلي معنا', 'contact us')));
                return;
            }
            renderProducts(products);
        } catch {
            append('p', say('تعذّر تحميل المنتجات. جرّبي مرة ثانية.', 'Products could not be loaded. Please try again.'));
        } finally {
            waiting.remove();
            send.disabled = photoInput.disabled = false;
            log.scrollTop = log.scrollHeight;
        }
    });
})();





