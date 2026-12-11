export default defineNitroPlugin(nitro => {
  nitro.hooks.hook('render:response', response => {
    const headers = response.headers
    if (headers?.['content-type']?.startsWith('text/html')) headers['cache-control'] = 'no-cache'
  })
})
