Component({
  properties: {
    priceLabel: {
      type: String,
      value: '合计',
    },
    priceText: {
      type: String,
      value: '',
    },
    note: {
      type: String,
      value: '',
    },
    primaryText: {
      type: String,
      value: '',
    },
    secondaryText: {
      type: String,
      value: '',
    },
    disabled: {
      type: Boolean,
      value: false,
    },
  },
  methods: {
    primary() {
      if (!this.properties.disabled) {
        this.triggerEvent('primary')
      }
    },
    secondary() {
      this.triggerEvent('secondary')
    },
  },
})
