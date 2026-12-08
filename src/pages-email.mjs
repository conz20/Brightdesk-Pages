import { createEmailComposer } from './vendor/brightdesk-design-system/email.js';

const pagesEmailButton = document.getElementById('pages-email-open');
const pagesEmailDialog = document.getElementById('pages-email-dialog');
const pagesEmailClose = document.getElementById('pages-email-close');
const pagesEmailComposerHost = document.getElementById('pages-email-composer');
const pagesDocumentTitle = document.getElementById('doc-title');

if (
  pagesEmailButton
  && pagesEmailDialog
  && pagesEmailClose
  && pagesEmailComposerHost
  && window.brightdesk?.launchAppId === 'pages'
) {
  pagesEmailButton.hidden = false;

  function createComposer() {
    pagesEmailComposerHost.replaceChildren();
    const subject = pagesDocumentTitle?.value?.trim() || '';

    const composer = createEmailComposer({
      document,
      title: 'New email',
      senders: [],
      initialDraft: {
        senderId: '',
        to: [],
        cc: [],
        bcc: [],
        subject,
        textBody: '',
        attachments: []
      },
      onOpenMailApp: async draft => {
        const openDefaultMailApp = window.brightdesk?.openDefaultMailApp;
        if (typeof openDefaultMailApp !== 'function') {
          return {
            ok: false,
            message: 'The default mail app handoff is not available in this Pages build.'
          };
        }
        return openDefaultMailApp({
          to: draft.to,
          cc: draft.cc,
          bcc: draft.bcc,
          subject: draft.subject,
          textBody: draft.textBody,
          attachments: draft.attachments
        });
      }
    });

    pagesEmailComposerHost.append(composer.element);
    return composer;
  }

  pagesEmailButton.addEventListener('click', () => {
    createComposer();
    if (!pagesEmailDialog.open) pagesEmailDialog.showModal();
    const recipient = pagesEmailComposerHost.querySelector('input[type="email"]');
    recipient?.focus();
  });

  pagesEmailClose.addEventListener('click', () => {
    if (pagesEmailDialog.open) pagesEmailDialog.close();
  });

  pagesEmailDialog.addEventListener('click', event => {
    if (event.target === pagesEmailDialog) pagesEmailDialog.close();
  });

  pagesEmailDialog.addEventListener('close', () => {
    pagesEmailComposerHost.replaceChildren();
  });
}
