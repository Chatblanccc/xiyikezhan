import { Spin } from 'antd';

export function PageLoading(): JSX.Element {
  return (
    <div className="page-loading" role="status" aria-label="页面加载中">
      <Spin size="large" tip="正在准备门店数据…">
        <div className="page-loading__space" />
      </Spin>
    </div>
  );
}
