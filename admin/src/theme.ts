import type { ThemeConfig } from 'antd';

export const brand = {
  paper: '#F7F2E8',
  card: '#FFFDF8',
  green: '#173D32',
  greenSoft: '#E8EFEA',
  red: '#C94A32',
  redSoft: '#FAEDE9',
  ink: '#2B2925',
  muted: '#6F665A',
  gold: '#B8965A',
  line: '#DED6C8',
} as const;

export const theme: ThemeConfig = {
  token: {
    colorPrimary: brand.green,
    colorInfo: brand.green,
    colorSuccess: '#4E7B5E',
    colorWarning: '#B7791F',
    colorError: brand.red,
    colorText: brand.ink,
    colorTextSecondary: brand.muted,
    colorBgBase: brand.paper,
    colorBgContainer: brand.card,
    colorBorder: brand.line,
    borderRadius: 10,
    borderRadiusLG: 14,
    fontFamily:
      'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif',
    controlHeight: 38,
  },
  components: {
    Layout: {
      bodyBg: brand.paper,
      headerBg: brand.card,
      siderBg: brand.green,
    },
    Menu: {
      darkItemBg: brand.green,
      darkSubMenuItemBg: brand.green,
      darkItemSelectedBg: '#FFFDF81A',
      darkItemSelectedColor: '#FFFFFF',
      darkItemColor: '#FFFDF8B8',
      itemBorderRadius: 9,
    },
    Table: {
      headerBg: '#F1EBDD',
      headerColor: brand.ink,
      rowHoverBg: '#FAF6ED',
    },
    Button: {
      primaryShadow: 'none',
    },
  },
};
