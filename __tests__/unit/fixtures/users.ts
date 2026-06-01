// Test fixtures for user-related tests

export const mockUsers = [
  {
    id: "1",
    name: "Alice Johnson",
    email: "alice@example.com",
    role: "admin",
  },
  {
    id: "2",
    name: "Bob Smith",
    email: "bob@example.com",
    role: "user",
  },
  {
    id: "3",
    name: "Charlie Brown",
    email: "charlie@example.com",
    role: "user",
  },
];

export const mockApiResponses = {
  users: {
    success: {
      status: 200,
      data: mockUsers,
    },
    error: {
      status: 500,
      error: "Internal server error",
    },
    notFound: {
      status: 404,
      error: "User not found",
    },
  },
};

export const testConstants = {
  TIMEOUT_MS: 1000,
  DEBOUNCE_MS: 300,
  API_BASE_URL: "http://localhost:3000/api",
};
