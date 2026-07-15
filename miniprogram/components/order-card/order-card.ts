Component({
  properties: {
    order: {
      type: Object,
      value: {},
    },
  },
  methods: {
    openOrder() {
      this.triggerEvent('open', { orderId: String(this.properties.order.id || '') })
    },
    primaryAction() {
      this.triggerEvent('action', {
        orderId: String(this.properties.order.id || ''),
        action: String(this.properties.order.primaryAction || ''),
      })
    },
    secondaryAction() {
      this.triggerEvent('action', {
        orderId: String(this.properties.order.id || ''),
        action: String(this.properties.order.secondaryAction || ''),
      })
    },
  },
})
