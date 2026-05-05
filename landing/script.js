'use strict';

/* =========================================================
   HEADER — sticky shadow + hamburger
   ========================================================= */
(function initHeader() {
  const header     = document.getElementById('header');
  const hamburger  = document.getElementById('hamburger');
  const mobileMenu = document.getElementById('mobileMenu');

  if (!header || !hamburger || !mobileMenu) return;

  window.addEventListener('scroll', () => {
    header.classList.toggle('scrolled', window.scrollY > 20);
  }, { passive: true });

  hamburger.addEventListener('click', () => {
    const isOpen = hamburger.classList.toggle('open');
    mobileMenu.classList.toggle('open', isOpen);
    hamburger.setAttribute('aria-expanded', String(isOpen));
    mobileMenu.setAttribute('aria-hidden', String(!isOpen));
  });

  mobileMenu.querySelectorAll('a').forEach(link => {
    link.addEventListener('click', () => {
      hamburger.classList.remove('open');
      mobileMenu.classList.remove('open');
      hamburger.setAttribute('aria-expanded', 'false');
      mobileMenu.setAttribute('aria-hidden', 'true');
    });
  });
})();

/* =========================================================
   SCROLL REVEAL — IntersectionObserver
   ========================================================= */
(function initReveal() {
  const targets = document.querySelectorAll(
    '.benefit-card, .area-card, .testimonial-card, ' +
    '.hero__stats, .section-header, .contact__info, .contact__form-wrap, ' +
    '.final-cta__content, .trust-bar__items'
  );

  targets.forEach(el => el.classList.add('reveal'));

  if (!('IntersectionObserver' in window)) {
    targets.forEach(el => el.classList.add('visible'));
    return;
  }

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add('visible');
          observer.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.12 }
  );

  targets.forEach(el => observer.observe(el));
})();

/* =========================================================
   PHONE MASK — (XX) X XXXX-XXXX
   ========================================================= */
(function initPhoneMask() {
  const phoneInput = document.getElementById('phone');
  if (!phoneInput) return;

  phoneInput.addEventListener('input', (e) => {
    let v = e.target.value.replace(/\D/g, '').slice(0, 11);
    if (v.length > 7) {
      v = `(${v.slice(0,2)}) ${v.slice(2,3)} ${v.slice(3,7)}-${v.slice(7)}`;
    } else if (v.length > 2) {
      v = `(${v.slice(0,2)}) ${v.slice(2)}`;
    } else if (v.length > 0) {
      v = `(${v}`;
    }
    e.target.value = v;
  });
})();

/* =========================================================
   FORM VALIDATION & SUBMISSION
   ========================================================= */
(function initForm() {
  const form       = document.getElementById('leadForm');
  const submitBtn  = document.getElementById('submitBtn');
  const btnText    = document.getElementById('btnText');
  const btnSpinner = document.getElementById('btnSpinner');
  const feedback   = document.getElementById('formFeedback');

  if (!form) return;

  const rules = {
    name: {
      el: document.getElementById('name'),
      err: document.getElementById('nameError'),
      validate: (v) => {
        if (!v.trim()) return 'Por favor, informe seu nome completo.';
        if (v.trim().split(' ').length < 2) return 'Informe nome e sobrenome.';
        return '';
      },
    },
    phone: {
      el: document.getElementById('phone'),
      err: document.getElementById('phoneError'),
      validate: (v) => {
        const digits = v.replace(/\D/g, '');
        if (!digits) return 'Por favor, informe seu telefone.';
        if (digits.length < 10) return 'Telefone inválido. Inclua o DDD.';
        return '';
      },
    },
    email: {
      el: document.getElementById('email'),
      err: document.getElementById('emailError'),
      validate: (v) => {
        if (v.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim())) return 'E-mail inválido.';
        return '';
      },
    },
    message: {
      el: document.getElementById('message'),
      err: document.getElementById('messageError'),
      validate: (v) => {
        if (!v.trim()) return 'Descreva brevemente seu caso.';
        if (v.trim().length < 20) return 'Por favor, seja um pouco mais detalhado (mínimo 20 caracteres).';
        return '';
      },
    },
  };

  function validateField(key) {
    const { el, err, validate } = rules[key];
    const msg = validate(el.value);
    err.textContent = msg;
    el.classList.toggle('error', !!msg);
    return !msg;
  }

  Object.keys(rules).forEach(key => {
    rules[key].el.addEventListener('blur', () => validateField(key));
    rules[key].el.addEventListener('input', () => {
      if (rules[key].el.classList.contains('error')) validateField(key);
    });
  });

  function setLoading(loading) {
    submitBtn.disabled = loading;
    btnText.hidden     = loading;
    btnSpinner.hidden  = !loading;
  }

  function showFeedback(type, message) {
    feedback.hidden    = false;
    feedback.className = `form-feedback ${type}`;
    feedback.textContent = message;
    feedback.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();

    const allValid = Object.keys(rules)
      .map(k => validateField(k))
      .every(Boolean);

    if (!allValid) {
      const firstErr = form.querySelector('.error');
      if (firstErr) firstErr.focus();
      return;
    }

    setLoading(true);
    feedback.hidden = true;

    const payload = {
      name:    rules.name.el.value.trim(),
      phone:   rules.phone.el.value.trim(),
      email:   rules.email.el.value.trim() || undefined,
      message: rules.message.el.value.trim(),
      source:  'landing-page',
      submittedAt: new Date().toISOString(),
    };

    try {
      const response = await fetch('http://localhost:7001/api/leads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.message || `Erro ${response.status}`);
      }

      showFeedback(
        'success',
        '✓ Recebemos seu contato! Um advogado especialista entrará em touch com você em até 24 horas.'
      );
      form.reset();
      Object.keys(rules).forEach(k => rules[k].el.classList.remove('error'));

    } catch (err) {
      const isNetworkError = err instanceof TypeError;
      showFeedback(
        'error',
        isNetworkError
          ? 'Não foi possível enviar. Verifique sua conexão ou ligue para (11) 4002-8922.'
          : `Ocorreu um erro: ${err.message}. Tente novamente ou entre em contato por telefone.`
      );
    } finally {
      setLoading(false);
    }
  });
})();

/* =========================================================
   ACTIVE NAV LINK — highlight on scroll
   ========================================================= */
(function initActiveNav() {
  const navLinks = document.querySelectorAll('.header__nav a');
  if (!navLinks.length) return;

  const sectionIds = ['inicio', 'beneficios', 'areas', 'depoimentos', 'contato'];
  const sections   = sectionIds.map(id => document.getElementById(id)).filter(Boolean);

  function onScroll() {
    let current = '';
    sections.forEach(section => {
      if (window.scrollY >= section.offsetTop - 100) current = section.id;
    });
    navLinks.forEach(link => {
      const href = link.getAttribute('href').replace('#', '');
      link.style.color = href === current ? 'var(--color-navy)' : '';
      link.style.fontWeight = href === current ? '700' : '';
    });
  }

  window.addEventListener('scroll', onScroll, { passive: true });
})();
