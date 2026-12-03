import { toResponse, vercelHandler } from "../demo4/app/vercelAdapter.js";

export default {
  fetch(request) {
    return toResponse(request, vercelHandler);
  }
};