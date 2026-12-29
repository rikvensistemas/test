// Precisa ser o PRIMEIRO import do index.js: vale para todas as funções carregadas depois.
import { setGlobalOptions } from "firebase-functions/v2";

setGlobalOptions({ region: "southamerica-east1", maxInstances: 5 });
