import axios from 'axios';
export const api = axios.create({ baseURL: '/api', timeout: 15000 });
api.interceptors.request.use((config) => {
  const token = sessionStorage.getItem('gather.token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (
      error.response?.status === 401 &&
      !/\/auth\/(login|register)$/.test(error.config?.url ?? '')
    ) {
      sessionStorage.removeItem('gather.token');
      window.dispatchEvent(new Event('session-expired'));
    }
    return Promise.reject(error);
  },
);
export function errorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data;
    if (data?.errors?.length)
      return data.errors
        .map(
          (e: { field: string; message: string }) => `${e.field}: ${e.message}`,
        )
        .join('. ');
    return (
      data?.message ??
      'Cannot reach the server. Please check your connection and try again.'
    );
  }
  return 'Something went wrong. Please try again.';
}
