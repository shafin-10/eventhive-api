import app from "./app";
import config from "./config/index";
import { initDB } from "./db";

const main = async () => {
  await initDB();
  app.listen(config.port, () => {
    console.log(`Server listening on port ${config.port}`);
  });
};

main();