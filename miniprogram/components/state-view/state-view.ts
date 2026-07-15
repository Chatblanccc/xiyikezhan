const ICONS: Record<string, string> = {
  empty: '/assets/icons/package-check.png',
  error: '/assets/icons/alert-circle.png',
  soldout: '/assets/icons/alert-circle.png',
  payment: '/assets/icons/alert-circle.png',
}

Component({
  properties: {
    type: {
      type: String,
      value: 'empty',
      observer(type: string) {
        this.setData({ icon: ICONS[type] || ICONS.empty })
      },
    },
    title: {
      type: String,
      value: '',
    },
    description: {
      type: String,
      value: '',
    },
    actionText: {
      type: String,
      value: '',
    },
  },
  data: {
    icon: ICONS.empty,
  },
  methods: {
    onAction() {
      this.triggerEvent('action')
    },
  },
})
