// The product name may change. Change it here and every page follows.
// In Markdown, write %PRODUCT% instead of the name.
export const product = {
  name: 'Hotel Desk',
  repo: 'https://github.com/kulmiss/hotel-desk',
}

export const fillProduct = (text) => text.replaceAll('%PRODUCT%', product.name)
