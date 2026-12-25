import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';

import { AVAILABLE_UPDATE_KEY, checkForUpdate } from '../lib/updates-client';

const TOAST_ID = 'check-for-updates';

export function useCheckForUpdates() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: checkForUpdate,
    onMutate: () => {
      toast.loading('Checking for updates…', { id: TOAST_ID });
    },
    onSuccess: async (version) => {
      await queryClient.cancelQueries({ queryKey: AVAILABLE_UPDATE_KEY });
      queryClient.setQueryData(AVAILABLE_UPDATE_KEY, version);
      if (version) {
        toast.info(`Version ${version} is available`, {
          id: TOAST_ID,
          description: 'Open the notice in the menu to see how to update.'
        });
      } else {
        toast.success('You have the latest version', { id: TOAST_ID });
      }
    },
    onError: (error) => {
      toast.error(error.message, { id: TOAST_ID });
    }
  });
}
