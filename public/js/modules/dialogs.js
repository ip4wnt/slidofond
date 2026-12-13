import { h } from './render.js';

function openOverlay(bodyBuilder) {
  return new Promise((resolve) => {
    const overlay = h('div', { class: 'modal-overlay' });
    function close(result) {
      overlay.remove();
      resolve(result);
    }
    overlay.appendChild(bodyBuilder(close));
    // Закрываем по клику на фон, только если и нажатие, и отпускание были на фоне:
    // иначе диалог закрывался бы, когда пользователь выделяет текст в поле или
    // кликает по всплывающему окну браузера поверх страницы.
    let downOnOverlay = false;
    overlay.addEventListener('mousedown', (e) => { downOnOverlay = e.target === overlay; });
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay && downOnOverlay) close(null);
      downOnOverlay = false;
    });
    document.body.appendChild(overlay);
    const firstInput = overlay.querySelector('input, textarea');
    if (firstInput) {
      firstInput.focus();
      firstInput.select();
    }
  });
}

// Простой промпт для ввода текста (название папки и т.п.)
export function promptDialog({ title, label, initialValue = '', confirmLabel = 'Сохранить' }) {
  return openOverlay((close) => {
    let value = initialValue;
    const input = h('input', {
      type: 'text',
      value: initialValue,
      'data-testid': 'input-prompt-dialog',
      onKeydown: (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          close(input.value.trim());
        }
        if (e.key === 'Escape') close(null);
      },
    });
    return h('div', { class: 'modal-box' }, [
      h('div', { class: 'modal-header' }, [h('h3', {}, title)]),
      h('div', { class: 'modal-body' }, [h('div', { class: 'field' }, [h('label', {}, label), input])]),
      h('div', { class: 'modal-footer' }, [
        h('button', { class: 'btn btn-secondary', onClick: () => close(null) }, 'Отмена'),
        h('button', { class: 'btn btn-primary', 'data-testid': 'button-confirm-prompt', onClick: () => close(input.value.trim()) }, confirmLabel),
      ]),
    ]);
  });
}

// Диалог подтверждения (удаление и т.п.)
export function confirmDialog({ title, message, confirmLabel = 'Удалить', danger = true }) {
  return openOverlay((close) =>
    h('div', { class: 'modal-box' }, [
      h('div', { class: 'modal-header' }, [h('h3', {}, title)]),
      h('div', { class: 'modal-body' }, [h('p', {}, message)]),
      h('div', { class: 'modal-footer' }, [
        h('button', { class: 'btn btn-secondary', onClick: () => close(false) }, 'Отмена'),
        h(
          'button',
          { class: danger ? 'btn btn-danger' : 'btn btn-primary', 'data-testid': 'button-confirm-dialog', onClick: () => close(true) },
          confirmLabel
        ),
      ]),
    ])
  );
}

// Поле ввода пароля без type="password".
// На сайте без HTTPS браузеры (Chrome, Яндекс Браузер) при фокусе в поле type="password"
// показывают предупреждение о незащищенном соединении и вмешиваются в форму. Поэтому
// используем обычное текстовое поле, а символы скрываем через CSS -webkit-text-security.
// Если браузер это свойство не поддерживает, остаемся на type="password".
const TEXT_SECURITY_SUPPORTED =
  typeof CSS !== 'undefined' && CSS.supports && CSS.supports('-webkit-text-security', 'disc');

export function secretInput(attrs = {}) {
  if (!TEXT_SECURITY_SUPPORTED) return h('input', { ...attrs, type: 'password' });
  return h('input', {
    ...attrs,
    type: 'text',
    class: ['secret-input', attrs.class].filter(Boolean).join(' '),
    autocomplete: 'off',
    autocapitalize: 'off',
    autocorrect: 'off',
    spellcheck: false,
    'data-lpignore': 'true',
    'data-1p-ignore': 'true',
    'data-form-type': 'other',
  });
}

// Смена пароля. requireCurrent — свой пароль (нужен текущий); иначе администратор задает пароль другому.
// onSubmit({ currentPassword, newPassword }) должен бросить ошибку, если сервер отказал: тогда
// диалог остается открытым и показывает текст ошибки. Возвращает true, если пароль изменен.
export function changePasswordDialog({ title = 'Смена пароля', subtitle = '', requireCurrent = false, onSubmit }) {
  return openOverlay((close) => {
    // minlength — только для нового пароля: текущий может быть короче (например, стартовый admin/admin)
    const field = (label, name, autocomplete, minlength) =>
      h('div', { class: 'field' }, [
        h('label', { for: `pwd-${name}` }, label),
        secretInput({ id: `pwd-${name}`, name, autocomplete, required: true, minlength, 'data-testid': `input-${name}` }),
      ]);
    const error = h('div', { class: 'field-error', role: 'alert', 'data-testid': 'password-error' });
    const submitBtn = h('button', { class: 'btn btn-primary', type: 'submit', 'data-testid': 'button-save-password' }, 'Сохранить');

    const form = h('form', {
      class: 'modal-box',
      autocomplete: 'off',
      onSubmit: async (e) => {
        e.preventDefault();
        const currentPassword = requireCurrent ? form.currentPassword.value : undefined;
        const newPassword = form.newPassword.value;
        if (newPassword.length < 6) { error.textContent = 'Пароль должен быть не короче 6 символов'; return; }
        if (newPassword !== form.repeatPassword.value) { error.textContent = 'Пароли не совпадают'; return; }
        error.textContent = '';
        submitBtn.disabled = true;
        try {
          await onSubmit({ currentPassword, newPassword });
          close(true);
        } catch (err) {
          error.textContent = err.message;
          submitBtn.disabled = false;
        }
      },
      onKeydown: (e) => { if (e.key === 'Escape') close(false); },
    }, [
      h('div', { class: 'modal-header' }, [h('h3', {}, title)]),
      h('div', { class: 'modal-body' }, [
        subtitle && h('p', { class: 'field-hint' }, subtitle),
        requireCurrent && field('Текущий пароль', 'currentPassword', 'current-password'),
        field('Новый пароль', 'newPassword', 'new-password', 6),
        field('Повторите новый пароль', 'repeatPassword', 'new-password', 6),
        error,
      ]),
      h('div', { class: 'modal-footer' }, [
        h('button', { class: 'btn btn-secondary', type: 'button', onClick: () => close(false) }, 'Отмена'),
        submitBtn,
      ]),
    ]);
    return form;
  });
}
