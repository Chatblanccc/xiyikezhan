Component({
  properties: {
    product: {
      type: Object,
      value: {},
    },
    quantity: {
      type: Number,
      value: 0,
    },
  },
  methods: {
    openDetail() {
      const productId = String(this.properties.product.id || '')
      if (productId) {
        this.triggerEvent('open', { productId })
      }
    },
    addToCart() {
      const productId = String(this.properties.product.id || '')
      if (!productId || this.properties.product.soldOut) {
        return
      }
      this.triggerEvent('add', { productId })
    },
  },
})
