/* Shared by workshop.html and register.html: mobile menu and closing date. */
(function () {

    'use strict';

    // End of February 28, 2027 in Austin (CST, UTC-6)
    const REGISTRATION_CLOSES = new Date('2027-03-01T00:00:00-06:00');


   /* mobile menu (these pages skip the main site's slider scripts)
    * ---------------------------------------------------- */
    const menuToggle = document.querySelector('.s-header__menu-toggle');

    menuToggle.addEventListener('click', function (e) {
        e.preventDefault();
        const open = !document.body.classList.contains('menu-is-open');
        menuToggle.classList.toggle('is-clicked', open);
        document.body.classList.toggle('menu-is-open', open);
    });


   /* registration closes automatically
    * ---------------------------------------------------- */
    if (new Date() >= REGISTRATION_CLOSES) {
        document.getElementById('registerClosed').hidden = false;
        document.querySelectorAll('[data-register-cta]').forEach(function (el) { el.hidden = true; });
    }

})();
