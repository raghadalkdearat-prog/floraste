(() => {
    const key = 'florea:login-attempt';
    const form = document.getElementById('florea-login-form');
    try {
        if (form) {
            sessionStorage.removeItem(key);
            form.addEventListener('submit', () => sessionStorage.setItem(key, String(Date.now())));
            return;
        }

        const attempt = Number(sessionStorage.getItem(key));
        if (!attempt) return;
        const authenticated = document.querySelector('[data-florea-authenticated="true"]');
        if (!authenticated && Date.now() - attempt < 120000) return;

        sessionStorage.removeItem(key);
        if (!authenticated || Date.now() - attempt >= 120000 ||
            matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    } catch {
        return;
    }

    const shower = document.createElement('div');
    shower.className = 'florea-petal-shower';
    shower.setAttribute('aria-hidden', 'true');

    const colors = ['#edb1c3', '#d87e9f', '#f5cbd7', '#b85978'];
    for (let index = 0; index < 26; index++) {
        const petal = document.createElement('span');
        petal.style.setProperty('--petal-x', (Math.random() * 100) + '%');
        petal.style.setProperty('--petal-drift', (Math.random() * 180 - 90) + 'px');
        petal.style.setProperty('--petal-size', (9 + Math.random() * 12) + 'px');
        petal.style.setProperty('--petal-delay', (Math.random() * 0.65) + 's');
        petal.style.setProperty('--petal-duration', (1.6 + Math.random() * 0.75) + 's');
        petal.style.setProperty('--petal-color', colors[index % colors.length]);
        shower.append(petal);
    }
    document.body.append(shower);
    setTimeout(() => shower.remove(), 3100);
})();
