import type { AdminOrderAction, CreateRefundRequest } from '@xiyi/contracts';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { App } from 'antd';
import { actionMeta } from '../lib/order';
import { adminApi } from '../lib/api';

export function useOrderOperations() {
  const queryClient = useQueryClient();
  const { message } = App.useApp();

  const invalidateOrders = async (): Promise<void> => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
      queryClient.invalidateQueries({ queryKey: ['orders'] }),
      queryClient.invalidateQueries({ queryKey: ['order'] }),
      queryClient.invalidateQueries({ queryKey: ['audit-logs'] }),
    ]);
  };

  const actionMutation = useMutation({
    mutationFn: ({
      orderId,
      action,
      reason,
      courierName,
      courierPhone,
    }: {
      orderId: string;
      action: AdminOrderAction;
      reason?: string;
      courierName?: string;
      courierPhone?: string;
    }) => adminApi.updateOrder(orderId, action, reason, courierName, courierPhone),
    onSuccess: async (_data, variables) => {
      await invalidateOrders();
      void message.success(`${actionMeta[variables.action].label}成功`);
    },
    onError: (error: Error) => void message.error(error.message),
  });

  const refundMutation = useMutation({
    mutationFn: ({ orderId, input }: { orderId: string; input: CreateRefundRequest }) =>
      adminApi.createRefund(orderId, input),
    onSuccess: async () => {
      await invalidateOrders();
      void message.success('退款申请已提交');
    },
    onError: (error: Error) => void message.error(error.message),
  });

  return { actionMutation, refundMutation };
}
