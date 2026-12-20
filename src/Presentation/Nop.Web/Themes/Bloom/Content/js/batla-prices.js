(() => {
    const language = document.documentElement.lang.toLowerCase();
    const isArabic = language.split('-')[0] === 'ar';
    const label = isArabic ? 'د.أ' : 'JOD';
    const jodAmount = /(\p{Nd}[\p{Nd}.,\u066B\u066C]*)([\s\u061C\u200E\u200F]*)(?:د\s*\.?\s*[اأ]\.?|JOD)(?![\p{L}\p{Nd}])/gu;
    const priceAreas = [
        '.prices', '.tier-prices .item-price', '.product-unit-price', '.product-subtotal',
        '.cart-total', '.order-total', '.mini-shopping-cart .price', '.mini-shopping-cart .totals',
        '#batla-results', '.product-price', '.price-range-filter'
    ].join(', ');

    function localizePrice(node) {
        const formatted = node.data.replace(jodAmount, (match, amount) => `${amount} ${label}`);
        if (node.data !== formatted) node.data = formatted;
    }

    function localizeArea(element) {
        const texts = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
        while (texts.nextNode()) localizePrice(texts.currentNode);
    }

    document.querySelectorAll(priceAreas).forEach(localizeArea);

    // Product options and cart actions can insert fresh price markup without a page load.
    const observer = new MutationObserver(records => {
        for (const record of records) {
            if (record.type === 'characterData') {
                if (record.target.parentElement?.closest(priceAreas)) localizePrice(record.target);
                continue;
            }

            for (const added of record.addedNodes) {
                if (added.nodeType === Node.TEXT_NODE) {
                    if (added.parentElement?.closest(priceAreas)) localizePrice(added);
                } else if (added.nodeType === Node.ELEMENT_NODE) {
                    if (added.closest(priceAreas)) localizeArea(added);
                    else added.querySelectorAll(priceAreas).forEach(localizeArea);
                }
            }
        }
    });
    observer.observe(document.body, { subtree: true, childList: true, characterData: true });
})();

