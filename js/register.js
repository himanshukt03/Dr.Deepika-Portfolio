/* Endo Core ATX registration form.
 * LazyForms stores each submission, emails it and adds it to the Google Sheet.
 * The endpoint lives in the form's action attribute in register.html. */
(function () {

    'use strict';

    // workshop.js has already closed registration
    if (!document.getElementById('registerClosed').hidden) return;

    const TIMEOUT_MS = 20000;
    const DRAFT_KEY = 'endo-core-atx-registration';

    const form = document.getElementById('workshopForm');
    const status = form.querySelector('.ws-status');
    const steps = Array.from(form.querySelectorAll('[data-step]'));
    const next = document.getElementById('stepNext');
    const back = document.getElementById('stepBack');
    const count = document.getElementById('stepCount');
    const progress = document.getElementById('progress');
    let current = 0;
    let shownAt = 0;


   /* steps
    * Each step is a browser history entry, so the phone's Back button
    * returns to the previous step instead of leaving the form.
    * ---------------------------------------------------- */
    function showStep(index) {
        current = index;
        shownAt = Date.now();
        steps.forEach(function (step, i) { step.hidden = i !== index; });
        count.textContent = 'Step ' + (index + 1) + ' of ' + steps.length;
        back.hidden = index === 0;
        next.textContent = index === steps.length - 1 ? 'Submit registration' : 'Continue';
        form.querySelector('.ws-required-note').hidden = !steps[index].querySelector('[required], [data-require-one]');
        showProgress(index);
        showStatus('');
    }

    // index = the step being filled in; steps.length = everything finished
    function showProgress(index) {
        Array.from(progress.children).forEach(function (item, i) {
            item.classList.toggle('is-done', i < index);
            if (i === index) item.setAttribute('aria-current', 'step');
            else item.removeAttribute('aria-current');
        });
    }

    function moveTo(index) {
        showStep(index);
        progress.scrollIntoView({ block: 'start', behavior: 'instant' });
        steps[index].querySelector('.ws-step__title').focus({ preventScroll: true });
    }

    function goTo(index) {
        history.pushState({ step: index }, '');
        moveTo(index);
    }

    back.addEventListener('click', function () { history.back(); });

    window.addEventListener('popstate', function (e) {
        if (form.hidden) {
            location.replace('workshop.html');
        } else if (!next.disabled) {
            moveTo((e.state && e.state.step) || 0);
        }
    });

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


   /* keep answers in this tab until they are sent, so a refresh or a look
    * back at the workshop page does not lose them
    * ---------------------------------------------------- */
    function draftFields() {
        return Array.from(form.elements).filter(function (el) {
            return el.name && el.name !== '_honey' && el.name !== 'course' && el.name !== 'signature_date';
        });
    }

    function saveDraft() {
        try {
            sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draftFields().map(function (el) {
                return el.type === 'checkbox' || el.type === 'radio' ? el.checked : el.value;
            })));
        } catch (err) { /* storage unavailable: the form still works */ }
    }

    function restoreDraft() {
        try {
            const saved = JSON.parse(sessionStorage.getItem(DRAFT_KEY));
            const fields = draftFields();
            if (!saved || saved.length !== fields.length) return;
            fields.forEach(function (el, i) {
                if (typeof saved[i] === 'boolean') el.checked = saved[i];
                else el.value = saved[i];
            });
        } catch (err) { /* start with an empty form */ }
    }

    function clearDraft() {
        try { sessionStorage.removeItem(DRAFT_KEY); } catch (err) { /* nothing stored */ }
    }

    restoreDraft();
    form.addEventListener('input', saveDraft);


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
        document.getElementById('licenseRequired').hidden = !needsLicense;
    }

    form.addEventListener('change', function (e) {
        // "None" can't be combined with loupes or a microscope
        if (e.target.name === 'magnification' && e.target.checked) {
            byName('magnification').forEach(function (el) {
                if ((e.target.value === 'None') !== (el.value === 'None')) el.checked = false;
            });
        }
        syncConditionalFields();
        saveDraft();
    });
    syncConditionalFields();


   /* validation
    * ---------------------------------------------------- */
    form.noValidate = true;

    const MISSING = {
        full_name: 'Please enter your full name.',
        email: 'Please enter your email address.',
        phone: 'Please enter your phone number.',
        other_credential: 'Please enter your credential.',
        license_number_state: 'Please enter your license number and state.',
        mailing_address: 'Please enter your mailing address.',
        city: 'Please enter your city.',
        state: 'Please enter your state.',
        zip: 'Please enter your ZIP code.',
        agreed_to_policies: 'Please agree to the course policies to continue.',
        signature: 'Please type your full name to sign.'
    };

    const STATES = ('AL Alabama|AK Alaska|AZ Arizona|AR Arkansas|CA California|CO Colorado|CT Connecticut|DE Delaware|' +
        'DC District of Columbia|FL Florida|GA Georgia|HI Hawaii|ID Idaho|IL Illinois|IN Indiana|IA Iowa|KS Kansas|' +
        'KY Kentucky|LA Louisiana|ME Maine|MD Maryland|MA Massachusetts|MI Michigan|MN Minnesota|MS Mississippi|' +
        'MO Missouri|MT Montana|NE Nebraska|NV Nevada|NH New Hampshire|NJ New Jersey|NM New Mexico|NY New York|' +
        'NC North Carolina|ND North Dakota|OH Ohio|OK Oklahoma|OR Oregon|PA Pennsylvania|RI Rhode Island|' +
        'SC South Carolina|SD South Dakota|TN Tennessee|TX Texas|UT Utah|VT Vermont|VA Virginia|WA Washington|' +
        'WV West Virginia|WI Wisconsin|WY Wyoming|PR Puerto Rico|GU Guam|VI US Virgin Islands|AS American Samoa|' +
        'MP Northern Mariana Islands|AA Armed Forces Americas|AE Armed Forces Europe|AP Armed Forces Pacific')
        .toLowerCase().split('|').reduce(function (all, s) { return all.concat(s.slice(0, 2), s.slice(3)); }, []);

    const isName = function (v) { return (v.match(/\p{L}/gu) || []).length >= 2 && !/[\d@<>=]/.test(v); };
    const plain = function (v) { return v.toLowerCase().replace(/[^\p{L}\p{M}]/gu, ''); };

    // Each check runs only when the field has an answer, and returns true when it is fine
    const RULES = {
        full_name: [isName, 'Please enter your name using letters only.'],
        email: [function (v) { return /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)*\.[^\s@.\d]{2,}$/.test(v); },
            'Please enter a valid email address, like name@example.com.'],
        phone: [function (v) {
            const main = v.replace(/\s*(ext\.?|x)\s*\d{1,6}$/i, '');
            const digits = main.replace(/\D/g, '');
            if (!/^\+?[\d\s().-]+$/.test(main)) return false;
            if (/^\+(?!1)/.test(main)) return digits.length >= 8 && digits.length <= 15;
            return /^1?[2-9]\d{2}[2-9]\d{6}$/.test(digits);
        }, 'Please enter a 10-digit phone number, like 512-555-0100.'],
        other_credential: [function (v) { return /\p{L}{2}/u.test(v.replace(/\./g, '')); }, 'Please enter your credential, like BDS.'],
        license_number_state: [function (v) { return /\d/.test(v) && /[a-z]{2}/i.test(v); },
            'Please enter both the number and the state, like 12345, TX.'],
        agd_ada_number: [function (v) { return (v.match(/\d/g) || []).length >= 4; }, 'Please enter a valid member number, or leave this blank.'],
        mailing_address: [function (v) { return v.length >= 5 && /\p{L}/u.test(v) && /\d/.test(v); },
            'Please enter your street address or PO box, including the number.'],
        city: [isName, 'Please enter a valid city name.'],
        state: [function (v) { return STATES.indexOf(v.toLowerCase().replace(/\./g, '')) !== -1; }, 'Please enter a US state, like TX or Texas.'],
        zip: [function (v) { return /^\d{5}(-\d{4})?$/.test(v); }, 'Please enter a 5-digit ZIP code, like 78701.'],
        dental_school_grad_year: [function (v) {
            const year = (v.match(/\b\d{4}\b/) || [])[0];
            return /\p{L}{2}/u.test(v) && year >= 1940 && year <= new Date().getFullYear() + 6;
        }, 'Please enter the school and a 4-digit year, like UTHSCSA, 2015.'],
        loupes_magnification: [function (v) {
            const m = v.match(/^(\d{1,2}(\.\d+)?)\s*x?$/i);
            return !!m && m[1] >= 1 && m[1] <= 20;
        }, 'Please enter a magnification, like 3.5x.'],
        signature: [function (v) { return plain(v) === plain(form.elements.full_name.value); },
            'Your signature must match the full name you entered in step 1.']
    };

    function messageFor(el) {
        const value = el.value.trim();
        const v = el.validity;
        if (v.valueMissing) return MISSING[el.name] || 'Please fill in this field.';
        if (v.badInput) return 'Please enter a number.';
        if (v.rangeUnderflow || v.rangeOverflow) return 'Please enter a number from ' + el.min + ' to ' + el.max + '.';
        const rule = RULES[el.name];
        if (rule && value && !rule[0](value)) return rule[1];
        return v.valid ? '' : 'Please check this field.';
    }

    function errorFor(field) {
        const group = field.dataset.requireOne;
        if (group && !byName(group).some(function (el) { return el.checked; })) {
            return { el: byName(group)[0], text: 'Please choose at least one.' };
        }
        const bad = Array.from(field.querySelectorAll('input, textarea')).find(function (el) {
            const blank = el.required && el.type !== 'checkbox' && el.type !== 'radio' && !el.value.trim();
            if (blank) el.value = '';
            return messageFor(el);
        });
        return bad ? { el: bad, text: messageFor(bad) } : null;
    }

    function showError(field, error) {
        const id = 'err-' + Array.from(form.querySelectorAll('.ws-field')).indexOf(field);
        let p = document.getElementById(id);
        field.classList.toggle('is-invalid', !!error);
        field.querySelectorAll('[aria-invalid]').forEach(function (el) {
            el.removeAttribute('aria-invalid');
            el.removeAttribute('aria-describedby');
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
        error.el.setAttribute('aria-describedby', id);
    }

    function validate(index) {
        let first = null;
        steps[index].querySelectorAll('.ws-field').forEach(function (field) {
            const error = errorFor(field);
            showError(field, error);
            if (error && !first) first = error.el;
        });
        if (first) {
            if (index !== current) goTo(index);
            first.focus({ preventScroll: true });
            first.closest('.ws-field').scrollIntoView({ block: 'center' });
            showStatus('Please correct the highlighted fields to continue.');
        }
        return !first;
    }

    // Once a field is flagged, clear the message as soon as it is fixed
    ['input', 'change'].forEach(function (type) {
        form.addEventListener(type, function () {
            const flagged = Array.from(form.querySelectorAll('.ws-field.is-invalid'));
            if (!flagged.length) return;
            flagged.forEach(function (field) { showError(field, errorFor(field)); });
            if (!form.querySelector('.ws-field.is-invalid')) showStatus('');
        });
    });

    // Check an answer when the visitor leaves the field. While the mouse is down
    // this waits, so a new message can't move the button being clicked.
    let pointerDown = false;
    document.addEventListener('pointerdown', function () { pointerDown = true; }, true);
    ['pointerup', 'pointercancel'].forEach(function (type) {
        window.addEventListener(type, function () { pointerDown = false; }, true);
    });
    form.addEventListener('focusout', function (e) {
        const el = e.target;
        const field = el.closest('.ws-field');
        if (!field || el.type === 'checkbox' || el.type === 'radio') return;
        const check = function () {
            if (!form.hidden && (el.value.trim() || el.validity.badInput)) showError(field, errorFor(field));
        };
        if (pointerDown) window.addEventListener('pointerup', function () { setTimeout(check); }, { once: true });
        else check();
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
        document.getElementById('doneReference').textContent = form.elements.reference.value;
        document.getElementById('doneEmail').textContent = form.elements.email.value.trim();
        clearDraft();
        form.reset();
        form.hidden = true;
        done.hidden = false;
        showProgress(steps.length);
        progress.scrollIntoView({ block: 'start', behavior: 'instant' });
        done.focus({ preventScroll: true });
    }

    form.addEventListener('submit', function (e) {
        e.preventDefault();
        // Ignore the second half of a double click on Continue
        if (next.disabled || Date.now() - shownAt < 400) return;
        showStatus('');
        if (!validate(current)) return;
        if (current < steps.length - 1) {
            goTo(current + 1);
            return;
        }
        if (!steps.every(function (step, i) { return validate(i); })) return;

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

    showStep((history.state && history.state.step) || 0);

})();
