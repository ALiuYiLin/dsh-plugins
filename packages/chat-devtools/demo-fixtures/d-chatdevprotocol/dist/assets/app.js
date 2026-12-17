const status = document.querySelector('[data-demo-status]')
const theme = document.querySelector('[data-demo-theme]')
const sandbox = document.querySelector('[data-demo-sandbox]')
const storage = document.querySelector('[data-demo-storage]')
const resize = document.querySelector('[data-demo-resize]')

if (status) status.textContent = 'script ran'

try {
  void window.parent.document.body
  if (sandbox) sandbox.textContent = 'sandbox: readable (unexpected)'
} catch {
  if (sandbox) sandbox.textContent = 'sandbox: blocked (correct)'
}

try {
  localStorage.setItem('chat-devtools-probe', '1')
  if (storage) storage.textContent = 'storage: readable (unexpected)'
} catch {
  if (storage) storage.textContent = 'storage: blocked (correct)'
}

window.addEventListener('message', event => {
  const data = event.data
  if (!data || data.type !== 'dsh-demo:theme') return
  const next = data.theme === 'dark' ? 'dark' : 'light'
  document.documentElement.dataset.demoTheme = next
  if (theme) theme.textContent = `theme: ${next}`
})

window.parent.postMessage({ type: 'dsh-demo:ready' }, '*')
window.setTimeout(() => {
  window.parent.postMessage({ type: 'dsh-demo:resize', height: 640 }, '*')
  if (resize) resize.textContent = 'resize: 640 sent'
}, 150)
