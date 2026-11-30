import { http } from '../api/http.js';

/** Downloads a file that needs the login. Throws the same kind of error as other requests. */
export async function downloadFile(path, filename) {
  let response;
  try {
    response = await http.get(path, { responseType: 'blob' });
  } catch (error) {
    // the error message also arrives as a file
    if (error.response?.data instanceof Blob) {
      error.response.data = JSON.parse((await error.response.data.text()) || 'null');
    }
    throw error;
  }
  const url = URL.createObjectURL(response.data);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
