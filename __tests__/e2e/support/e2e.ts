// This file runs before each test file
Cypress.on("uncaught:exception", (err) => {
  // Ignore certain errors that don't break the app
  if (err.message.includes("ResizeObserver")) {
    return false;
  }
});
