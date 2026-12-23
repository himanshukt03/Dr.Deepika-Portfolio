/* Endo Core ATX registration form.
 * LazyForms stores each submission, emails it and adds it to the Google Sheet.
 * The endpoint lives in the form's action attribute in workshop.html. */
(function () {

    'use strict';

    // End of February 28, 2027 in Austin (CST, UTC-6)
    const REGISTRATION_CLOSES = new Date('2027-03-01T00:00:00-06:00');
    const TIMEOUT_MS = 20000;


   /* mobile menu (this page skips the main site's slider scripts)
    * ---------------------------------------------------- */
    const menuToggle = document.querySelector('.s-header__menu-toggle');

    function setMenu(open) {
        menuToggle.classList.toggle('is-clicked', open);
        document.body.classList.toggle('menu-is-open', open);
    }

    menuToggle.addEventListener('click', function (e) {
        e.preventDefault();
        setMenu(!document.body.classList.contains('menu-is-open'));
    });


   /* registration closes automatically
    * ---------------------------------------------------- */
    if (new Date() >= REGISTRATION_CLOSES) {
        document.getElementById('registerClosed').hidden = false;
        document.querySelectorAll('[data-register-cta]').forEach(function (el) { el.hidden = true; });
        return;
    }


   /* dialog and steps
    * ---------------------------------------------------- */
    const dialog = document.getElementById('registerDialog');
    const form = document.getElementById('workshopForm');
    const status = form.querySelector('.ws-status');
    const steps = Array.from(form.querySelectorAll('[data-step]'));
    const next = document.getElementById('stepNext');
    const back = document.getElementById('stepBack');
    const count = document.getElementById('stepCount');
    let current = 0;
    let shownAt = 0;

    function showStep(index) {
        current = index;
        shownAt = Date.now();
        steps.forEach(function (step, i) { step.hidden = i !== index; });
        count.textContent = 'Step ' + (index + 1) + ' of ' + steps.length;
        back.hidden = index === 0;
        next.textContent = index === steps.length - 1 ? 'Submit registration' : 'Continue';
        showStatus('');
        form.querySelector('.ws-dialog__body').scrollTop = 0;
        steps[index].querySelector('.ws-step__title').focus({ preventScroll: true });
    }

    // Closing keeps the answers, so reopening carries on where the visitor left off
    function openDialog() {
        setMenu(false);
        if (!dialog.open) dialog.showModal();
        if (!form.hidden) steps[current].querySelector('.ws-step__title').focus({ preventScroll: true });
    }

    document.querySelectorAll('.ws-open').forEach(function (link) {
        link.addEventListener('click', function (e) {
            e.preventDefault();
            openDialog();
        });
    });
    document.getElementById('registerClose').addEventListener('click', function () { dialog.close(); });
    back.addEventListener('click', function () { showStep(current - 1); });

    const byName = function (name) {
        return Array.from(form.elements).filter(function (el) { return el.name === name; });
    };
    const isChecked = function (name, value) {
        return byName(name).some(function (el) { return el.value === value && el.checked; });
    };

    // Same reference on every retry, so an accidental double send is easy to spot in the sheet
    const reference = 'ATX-' + Date.now().toString(36).slice(-5).toUpperCase() +
        Math.random().toString(36).slice(2, 4).toUpperCase();
    form.elements.reference.value = reference;


   /* fields that depend on another answer
    * ---------------------------------------------------- */
    function toggleExtra(id, show) {
        const wrap = document.getElementById(id);
        const input = wrap.querySelector('input');
        wrap.hidden = !show;
        if (!show) input.value = '';
    }

    function syncConditionalFields() {
        const otherCredential = isChecked('credentials', 'Other');
        toggleExtra('otherCredentialWrap', otherCredential);
        form.elements.other_credential.required = otherCredential;
        toggleExtra('loupesWrap', isChecked('magnification', 'Loupes'));

        // Students and residents may not hold a licence yet
        const needsLicense = !isChecked('credentials', 'Dental Student / Resident');
        form.elements.license_number_state.required = needsLicense;
        document.getElementById('licenseOptional').hidden = needsLicense;
    }

    form.addEventListener('change', function (e) {
        // "None" can't be combined with loupes or a microscope
        if (e.target.name === 'magnification' && e.target.checked) {
            byName('magnification').forEach(function (el) {
                if ((e.target.value === 'None') !== (el.value === 'None')) el.checked = false;
            });
        }
        syncConditionalFields();
    });
    syncConditionalFields();


   /* validation
    * ---------------------------------------------------- */
    form.noValidate = true;

    function messageFor(el) {
        const v = el.validity;
        if (v.valueMissing) {
            if (el.type === 'radio') return 'Please choose an option.';
            if (el.type === 'checkbox') return 'Please tick this box to continue.';
            return 'Please fill in this field.';
        }
        if (v.typeMismatch && el.type === 'email') return 'Please enter a valid email address, like name@example.com.';
        if (v.rangeUnderflow || v.rangeOverflow || v.badInput || v.stepMismatch) return 'Please enter a valid number.';
        return el.title || 'Please check this field.';
    }

    function errorFor(field) {
        const group = field.dataset.requireOne;
        if (group && !byName(group).some(function (el) { return el.checked; })) {
            return { el: byName(group)[0], text: 'Please choose at least one.' };
        }
        const bad = Array.from(field.querySelectorAll('input, textarea')).find(function (el) {
            const blank = el.required && el.type !== 'checkbox' && el.type !== 'radio' && !el.value.trim();
            if (blank) el.value = '';
            return !el.validity.valid;
        });
        return bad ? { el: bad, text: messageFor(bad) } : null;
    }

    function showError(field, error) {
        const id = 'err-' + Array.from(form.querySelectorAll('.ws-field')).indexOf(field);
        let p = document.getElementById(id);
        field.classList.toggle('is-invalid', !!error);
        field.querySelectorAll('[aria-invalid]').forEach(function (el) {
            el.removeAttribute('aria-invalid');
            el.removeAttribute('aria-errormessage');
        });
        if (!error) {
            if (p) p.remove();
            return;
        }
        if (!p) {
            p = document.createElement('p');
            p.id = id;
            p.className = 'ws-error';
            field.appendChild(p);
        }
        p.textContent = error.text;
        error.el.setAttribute('aria-invalid', 'true');
        error.el.setAttribute('aria-errormessage', id);
    }

    function validate() {
        let first = null;
        steps[current].querySelectorAll('.ws-field').forEach(function (field) {
            const error = errorFor(field);
            showError(field, error);
            if (error && !first) first = error.el;
        });
        if (first) {
            first.focus({ preventScroll: true });
            first.closest('.ws-field').scrollIntoView({ block: 'center' });
        }
        return !first;
    }

    // Once a field is flagged, clear the message as soon as it is fixed
    ['input', 'change'].forEach(function (type) {
        form.addEventListener(type, function () {
            form.querySelectorAll('.ws-field.is-invalid').forEach(function (field) {
                showError(field, errorFor(field));
            });
        });
    });


   /* sending
    * ---------------------------------------------------- */
    // Sheets reads a leading "+" as a formula, so store US numbers as (512) 555-0100
    function formatPhone(value) {
        const digits = value.replace(/\D/g, '').replace(/^1(?=\d{10}$)/, '');
        if (digits.length === 10) return '(' + digits.slice(0, 3) + ') ' + digits.slice(3, 6) + '-' + digits.slice(6);
        return value.replace(/^\s*\+\s*/, '');
    }

    // LazyForms takes the sheet's columns from the first submission, so every
    // field is always sent (blank = N/A) and tick-box groups become one value.
    function collect() {
        const values = new Map();
        Array.from(form.elements).forEach(function (el) {
            if (!el.name) return;
            if (el.type === 'checkbox' || el.type === 'radio') {
                const picked = values.get(el.name) || [];
                if (el.checked) picked.push(el.value);
                values.set(el.name, picked);
            } else {
                values.set(el.name, el.value.trim());
            }
        });
        values.set('phone', formatPhone(values.get('phone')));

        const data = new FormData();
        values.forEach(function (value, name) {
            const text = Array.isArray(value) ? value.join(', ') : value;
            data.append(name, text || (name.charAt(0) === '_' ? '' : 'N/A'));
        });
        return data;
    }

    function showStatus(text, isPreview) {
        status.textContent = text;
        status.classList.toggle('is-preview', !!isPreview);
    }

    function showSuccess() {
        const done = document.getElementById('registerDone');
        document.getElementById('doneReference').textContent = reference;
        document.getElementById('doneEmail').textContent = form.elements.email.value.trim();
        form.reset();
        form.hidden = true;
        count.hidden = true;
        done.hidden = false;
        done.focus({ preventScroll: true });
    }

    form.addEventListener('submit', function (e) {
        e.preventDefault();
        // Ignore the second half of a double click on Continue
        if (next.disabled || Date.now() - shownAt < 400) return;
        showStatus('');
        if (!validate()) return;
        if (current < steps.length - 1) {
            showStep(current + 1);
            return;
        }

        const now = new Date();
        form.elements.signature_date.value = [
            now.getFullYear(),
            String(now.getMonth() + 1).padStart(2, '0'),
            String(now.getDate()).padStart(2, '0')
        ].join('-');

        const endpoint = form.getAttribute('action');
        if (endpoint.indexOf('YOUR_FORM_ID') !== -1) {
            showStatus('Preview only: this form is not connected yet, so nothing was sent.', true);
            return;
        }

        const controller = new AbortController();
        const timer = setTimeout(function () { controller.abort(); }, TIMEOUT_MS);
        next.disabled = true;
        back.disabled = true;
        next.textContent = 'Sending...';

        fetch(endpoint, {
            method: 'POST',
            body: collect(),
            headers: { 'Accept': 'application/json' },
            signal: controller.signal
        })
        .then(function (res) {
            return res.json().then(function (data) {
                if (!res.ok || data.success !== true) throw new Error('Not accepted');
            });
        })
        .then(showSuccess)
        .catch(function () {
            showStatus('We could not confirm your registration. Your answers are still here, so please try again. If it keeps happening, call 512-507-5151 or email dlganne@hotmail.com.');
        })
        .finally(function () {
            clearTimeout(timer);
            next.disabled = false;
            back.disabled = false;
            next.textContent = 'Submit registration';
        });
    });

    if (location.hash === '#register') openDialog();

})();
