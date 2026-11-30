import { useState } from 'react';
import Icon from '../../components/Icon.jsx';

export default function PasswordInput({ icon = false, className = '', ...props }) {
  const [visible, setVisible] = useState(false);
  return (
    <div className={`input-wrap ${icon ? 'input-icon' : ''}`}>
      {icon && <Icon name="lock" className="sm" />}
      <input className={`input ${className}`} type={visible ? 'text' : 'password'} {...props} />
      <button
        type="button"
        className="addon"
        onClick={() => setVisible(!visible)}
        aria-label={visible ? 'Hide password' : 'Show password'}
      >
        <Icon name="eye" />
      </button>
    </div>
  );
}
