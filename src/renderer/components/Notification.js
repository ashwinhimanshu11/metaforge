import React, { useEffect } from 'react';
import { useApp } from '../store/AppContext';

export default function Notification() {
  const { state, dispatch } = useApp();
  const { notification } = state;

  useEffect(() => {
    if (!notification) return;
    const timer = setTimeout(() => dispatch({ type: 'CLEAR_NOTIFICATION' }), 4000);
    return () => clearTimeout(timer);
  }, [notification, dispatch]);

  if (!notification) return null;

  return (
    <div className={`toast toast-${notification.type}`}>
      <span className="toast-icon">
        {notification.type === 'success' ? '✓' : notification.type === 'error' ? '✗' : 'ℹ'}
      </span>
      {notification.message}
      <button className="toast-close" onClick={() => dispatch({ type: 'CLEAR_NOTIFICATION' })}>×</button>
    </div>
  );
}
