import { handle } from "../src/routes.js";

export default {
  fetch(request) {
    return handle(request);
  }
};
