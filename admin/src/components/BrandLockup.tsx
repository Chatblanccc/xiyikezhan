import { FireFilled } from '@ant-design/icons';

export function BrandLockup(): JSX.Element {
  return (
    <div className="brand-lockup" aria-label="希夷客栈运营后台">
      <span className="brand-lockup__seal" aria-hidden="true">
        <FireFilled />
      </span>
      <span>
        <strong>希夷客栈</strong>
        <small>门店运营</small>
      </span>
    </div>
  );
}
