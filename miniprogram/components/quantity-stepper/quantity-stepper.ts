Component({
  properties: {
    value: {
      type: Number,
      value: 1,
    },
    min: {
      type: Number,
      value: 0,
    },
    max: {
      type: Number,
      value: 99,
    },
    compact: {
      type: Boolean,
      value: false,
    },
    disabled: {
      type: Boolean,
      value: false,
    },
  },
  methods: {
    decrease() {
      if (this.properties.disabled) {
        return
      }
      const value = Math.max(this.properties.min, this.properties.value - 1)
      this.triggerEvent('change', { value, delta: -1 })
    },
    increase() {
      if (this.properties.disabled) {
        return
      }
      const value = Math.min(this.properties.max, this.properties.value + 1)
      this.triggerEvent('change', { value, delta: 1 })
    },
  },
})
