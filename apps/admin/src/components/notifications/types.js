import {
  AuditOutlined,
  BellOutlined,
  CheckCircleOutlined,
  CheckSquareOutlined,
  ClockCircleOutlined,
  CloseCircleOutlined,
  ExclamationCircleOutlined,
  InfoCircleOutlined,
  SafetyOutlined,
  UserOutlined,
} from '@ant-design/icons'

// [name, icon, colours]. The names of the server's catalogue (backend:
// services/notifications/catalogue.js).
export const TYPES = {
  INFO: ['Information', InfoCircleOutlined, 'bg-info-surface text-info'],
  SUCCESS: ['Good news', CheckCircleOutlined, 'bg-success-surface text-success'],
  WARNING: ['Warning', ExclamationCircleOutlined, 'bg-warning-surface text-warning'],
  ERROR: ['Problem', CloseCircleOutlined, 'bg-danger-surface text-danger'],
  SYSTEM: ['Account', SafetyOutlined, 'bg-surface-muted text-fg-secondary'],
  TASK: ['Work to do', CheckSquareOutlined, 'bg-mint text-fg-accent'],
  USER: ['People', UserOutlined, 'bg-info-surface text-info'],
  APPROVAL: ['To decide', AuditOutlined, 'bg-warning-surface text-warning'],
  REMINDER: ['Reminder', ClockCircleOutlined, 'bg-info-surface text-info'],
}

/** A type this page does not know yet still gets a bell. */
export const typeOf = (type) => TYPES[type] ?? ['Notification', BellOutlined, 'bg-surface-muted text-fg-secondary']
