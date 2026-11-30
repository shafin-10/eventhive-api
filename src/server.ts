import app from "./app";
import config from "./config/index";
import { initDB } from "./db";

const main = async () => {
  initDB();
  app.listen(config.port, () => {
    console.log(`Server litsening to port ${config.port}`);
  });
};

main();