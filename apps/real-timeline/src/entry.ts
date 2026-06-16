import { Runtime } from "foldkit";
import { init, Model, Message, subscriptions, update, view } from "./main.ts";

Runtime.run(
  Runtime.makeProgram({
    Model,
    init,
    update,
    view,
    container: document.getElementById("root"),
    devTools: {
      Message,
    },
    subscriptions,
  }),
);
