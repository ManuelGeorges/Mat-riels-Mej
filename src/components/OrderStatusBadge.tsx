import React from 'react';
import { OrderStatus } from '../types';
import {
  Clock,
  CheckCircle2,
  AlertCircle,
  PackageCheck,
  Truck,
  RotateCcw,
  XCircle,
  FileEdit,
  Eye,
  AlertTriangle,
} from 'lucide-react';

interface Props {
  status: OrderStatus;
  size?: 'sm' | 'md' | 'lg';
}

export const OrderStatusBadge: React.FC<Props> = ({ status, size = 'md' }) => {
  const config: Record<
    OrderStatus,
    { label: string; bg: string; text: string; border: string; icon: React.ReactNode }
  > = {
    draft: {
      label: 'Draft',
      bg: 'bg-slate-100',
      text: 'text-slate-700',
      border: 'border-slate-300',
      icon: <FileEdit className="w-3.5 h-3.5" />,
    },
    submitted: {
      label: 'Submitted',
      bg: 'bg-blue-50',
      text: 'text-blue-700',
      border: 'border-blue-200',
      icon: <Clock className="w-3.5 h-3.5" />,
    },
    under_review: {
      label: 'Under Review',
      bg: 'bg-indigo-50',
      text: 'text-indigo-700',
      border: 'border-indigo-200',
      icon: <Eye className="w-3.5 h-3.5" />,
    },
    changes_requested: {
      label: 'Changes Requested',
      bg: 'bg-amber-50',
      text: 'text-amber-800',
      border: 'border-amber-300',
      icon: <AlertTriangle className="w-3.5 h-3.5" />,
    },
    partially_available: {
      label: 'Partially Available',
      bg: 'bg-orange-50',
      text: 'text-orange-800',
      border: 'border-orange-200',
      icon: <AlertCircle className="w-3.5 h-3.5" />,
    },
    preparing: {
      label: 'Preparing',
      bg: 'bg-sky-50',
      text: 'text-sky-800',
      border: 'border-sky-300',
      icon: <PackageCheck className="w-3.5 h-3.5" />,
    },
    ready_for_collection: {
      label: 'Confirmed',
      bg: 'bg-emerald-100',
      text: 'text-emerald-900',
      border: 'border-emerald-400 font-semibold',
      icon: <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />,
    },
    collected: {
      label: 'Picked Up',
      bg: 'bg-teal-50',
      text: 'text-teal-800',
      border: 'border-teal-200',
      icon: <Truck className="w-3.5 h-3.5" />,
    },
    partially_returned: {
      label: 'Partially Returned',
      bg: 'bg-purple-50',
      text: 'text-purple-800',
      border: 'border-purple-300',
      icon: <RotateCcw className="w-3.5 h-3.5" />,
    },
    returned_completed: {
      label: 'Returned / Completed',
      bg: 'bg-emerald-50',
      text: 'text-emerald-800',
      border: 'border-emerald-200',
      icon: <CheckCircle2 className="w-3.5 h-3.5" />,
    },
    cancelled: {
      label: 'Cancelled',
      bg: 'bg-slate-100',
      text: 'text-slate-600',
      border: 'border-slate-300',
      icon: <XCircle className="w-3.5 h-3.5" />,
    },
    rejected: {
      label: 'Rejected',
      bg: 'bg-rose-50',
      text: 'text-rose-800',
      border: 'border-rose-200',
      icon: <XCircle className="w-3.5 h-3.5" />,
    },
  };

  const current = config[status] || {
    label: status,
    bg: 'bg-slate-100',
    text: 'text-slate-700',
    border: 'border-slate-300',
    icon: <Clock className="w-3.5 h-3.5" />,
  };

  const sizeClasses = {
    sm: 'text-xs px-2 py-0.5 gap-1',
    md: 'text-xs px-2.5 py-1 gap-1.5',
    lg: 'text-sm px-3.5 py-1.5 gap-2 font-medium',
  };

  return (
    <span
      className={`inline-flex items-center rounded-full border shadow-xs ${current.bg} ${current.text} ${current.border} ${sizeClasses[size]}`}
    >
      {current.icon}
      <span>{current.label}</span>
    </span>
  );
};
