"use strict";
// Tries the other way of closing: an extra copy leaves at once instead of asking to quit before it has started.
const { app } = require("electron");
const quit = app.quit.bind(app);
app.quit = () => (app.isReady() ? quit() : app.exit(0));
