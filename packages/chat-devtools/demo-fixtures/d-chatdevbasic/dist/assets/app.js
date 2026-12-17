const status = document.querySelector('[data-demo-status]')
if (status) status.textContent = 'script ran'

let count = 0
const counter = document.querySelector('[data-demo-counter]')
counter?.addEventListener('click', () => {
  count += 1
  counter.textContent = `clicks: ${count}`
})
