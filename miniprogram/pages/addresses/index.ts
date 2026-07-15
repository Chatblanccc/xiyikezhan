import { addressSummary, readAddresses, removeAddress, saveAddress, selectAddress } from '../../utils/addresses'
import type { Address } from '../../utils/types'

interface AddressForm {
  contactName: string
  phone: string
  province: string
  city: string
  district: string
  detail: string
  label: string
  isDefault: boolean
}

interface AddressView extends Address {
  phoneDisplay: string
  summary: string
}

const EMPTY_FORM: AddressForm = {
  contactName: '',
  phone: '',
  province: '广东省',
  city: '深圳市',
  district: '南山区',
  detail: '',
  label: '家',
  isDefault: false,
}

Page({
  data: {
    addresses: [] as AddressView[],
    selectMode: false,
    showForm: false,
    editingId: '',
    form: EMPTY_FORM,
  },
  onLoad(query: Record<string, string | undefined>) {
    this.setData({ selectMode: query.mode === 'select' })
  },
  onShow() {
    this.refresh()
  },
  refresh() {
    const addresses = readAddresses().map((address) => ({
      ...address,
      phoneDisplay: address.phone.replace(/^(\d{3})\d{4}(\d{4})$/, '$1****$2'),
      summary: addressSummary(address),
    }))
    this.setData({ addresses })
  },
  addManualAddress() {
    this.setData({
      showForm: true,
      editingId: '',
      form: { ...EMPTY_FORM, isDefault: this.data.addresses.length === 0 },
    })
  },
  editAddress(event: WechatMiniprogram.BaseEvent) {
    const addressId = String(event.currentTarget.dataset.id)
    const address = this.data.addresses.find((item) => item.id === addressId)
    if (!address) {
      return
    }
    this.setData({
      showForm: true,
      editingId: addressId,
      form: {
        contactName: address.contactName,
        phone: address.phone,
        province: address.province,
        city: address.city,
        district: address.district,
        detail: address.detail,
        label: address.label,
        isDefault: address.isDefault,
      },
    })
  },
  cancelForm() {
    this.setData({ showForm: false, editingId: '', form: EMPTY_FORM })
  },
  onFormInput(event: WechatMiniprogram.Input) {
    const field = String(event.currentTarget.dataset.field)
    const value = event.detail.value
    const form = { ...this.data.form }
    switch (field) {
      case 'contactName':
        form.contactName = value
        break
      case 'phone':
        form.phone = value
        break
      case 'province':
        form.province = value
        break
      case 'city':
        form.city = value
        break
      case 'district':
        form.district = value
        break
      case 'detail':
        form.detail = value
        break
      case 'label':
        form.label = value
        break
    }
    this.setData({ form })
  },
  onDefaultChange(event: WechatMiniprogram.SwitchChange) {
    this.setData({ form: { ...this.data.form, isDefault: event.detail.value } })
  },
  saveManualAddress() {
    const form = this.data.form
    if (!form.contactName.trim()) {
      wx.showToast({ title: '请填写联系人', icon: 'none' })
      return
    }
    if (!/^1\d{10}$/.test(form.phone)) {
      wx.showToast({ title: '请填写有效手机号', icon: 'none' })
      return
    }
    if (!form.city.trim() || !form.district.trim() || !form.detail.trim()) {
      wx.showToast({ title: '请完善地址信息', icon: 'none' })
      return
    }
    const address: Address = {
      id: this.data.editingId || `address-${Date.now()}`,
      ...form,
      contactName: form.contactName.trim(),
      detail: form.detail.trim(),
      label: form.label.trim() || '其他',
    }
    saveAddress(address)
    this.setData({ showForm: false, editingId: '', form: EMPTY_FORM })
    this.refresh()
    if (this.data.selectMode) {
      selectAddress(address)
      wx.navigateBack()
    }
  },
  chooseWechatAddress() {
    wx.chooseAddress({
      success: (result) => {
        const address: Address = {
          id: `address-${Date.now()}`,
          contactName: result.userName,
          phone: result.telNumber,
          province: result.provinceName,
          city: result.cityName,
          district: result.countyName,
          detail: result.detailInfo,
          label: '微信地址',
          isDefault: this.data.addresses.length === 0,
        }
        saveAddress(address)
        selectAddress(address)
        this.refresh()
        if (this.data.selectMode) {
          wx.navigateBack()
        }
      },
      fail: () => {
        wx.showToast({ title: '未能读取微信地址，可手动填写', icon: 'none' })
      },
    })
  },
  useAddress(event: WechatMiniprogram.BaseEvent) {
    if (!this.data.selectMode) {
      return
    }
    const addressId = String(event.currentTarget.dataset.id)
    const address = this.data.addresses.find((item) => item.id === addressId)
    if (!address) {
      return
    }
    selectAddress(address)
    wx.navigateBack()
  },
  deleteAddress(event: WechatMiniprogram.BaseEvent) {
    const addressId = String(event.currentTarget.dataset.id)
    wx.showModal({
      title: '删除这个地址？',
      content: '删除后需要重新填写才能用于外送。',
      confirmText: '删除',
      confirmColor: '#C94A32',
      success: (result) => {
        if (result.confirm) {
          removeAddress(addressId)
          this.refresh()
        }
      },
    })
  },
})
