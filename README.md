
# Warehouse Asset Management System

A web-based Warehouse Asset Management System developed to digitize warehouse asset registration, tracking, assignments, maintenance, and reporting.

This system provides a centralized platform for managing warehouse assets, monitoring their status, maintaining employee assignments, recording maintenance activities, and generating reports.

---

## Features

### Asset Management
- Register new assets
- Assign unique Asset IDs
- Select asset categories
- Upload asset photographs
- Automatically record registration date and time
- Search assets by Asset ID
- View individual asset details
- Track asset status
- Delete assets with safeguards

### Categories Management
- Create asset categories
- View available categories
- Manage category records

### Employee Management
- Add employees
- View employee records
- Manage employee information
- Deactivate employees

### Assignments Management
- Assign assets to employees
- Record assignment dates
- Track assigned assets
- Return assets
- Record return dates and return notes
- Maintain assignment history

### Maintenance Management
- Start maintenance records
- Record maintenance costs
- Record maintenance dates and notes
- Complete maintenance
- Track assets under maintenance
- Validate maintenance costs

### Dashboard
- Overview of warehouse assets
- Asset status summary
- Important management information

### Reports
- Generate asset reports
- View system records
- Export reports to CSV

### Activity Logs
- Track important system activities
- Maintain records of user actions

### User Management
- Create and manage users
- Role-based access control
- Admin, Manager, and Viewer roles

### Additional Features
- Responsive design for mobile devices
- Photograph upload and viewing
- SQLite database
- Authentication using JWT
- Protection against unsafe asset deletion
- LAN access for devices connected to the same network

---

## Technologies Used

| Component | Technology |
|---|---|
| Frontend | React.js |
| Frontend Tool | Vite |
| Styling | CSS |
| Backend | Node.js |
| Backend Framework | Express.js |
| Database | SQLite |
| Authentication | JSON Web Token (JWT) |
| File Upload | Multer |
| Programming Languages | JavaScript |
| Version Control | Git |
| Repository | GitHub |

---

## Project Structure

```text
Warehouse-Asset-Management-System/
│
├── backend/
│   ├── middleware/
│   │   └── auth.js
│   ├── database.js
│   ├── server.js
│   ├── package.json
│   ├── package-lock.json
│   ├── .env.example
│   └── uploads/
│
├── frontend/
│   ├── public/
│   ├── src/
│   │   ├── assets/
│   │   ├── App.jsx
│   │   ├── App.css
│   │   ├── index.css
│   │   └── main.jsx
│   ├── package.json
│   ├── package-lock.json
│   └── vite.config.js
│
├── .gitignore
└── README.md
```

---

## Requirements

Install the following software before running the project:

- Node.js
- npm
- Git
- Web browser

Node.js includes npm.

Download Node.js:

https://nodejs.org/

Verify installation:

```bash
node --version
npm --version
git --version
```

---

# Installation and Setup

## Step 1: Clone the Repository

Open PowerShell or Command Prompt and run:

```bash
git clone https://github.com/rijab394158-alt/Warehouse-Asset-Management-System.git
```

---

## Step 2: Navigate to the Project

```bash
cd Warehouse-Asset-Management-System
```

---

# Backend Setup

## Step 3: Navigate to the Backend

```bash
cd backend
```

## Step 4: Install Backend Dependencies

```bash
npm install
```

This installs the required backend packages.

## Step 5: Configure Environment Variables

Create your environment configuration file by copying the example:

### Windows PowerShell

```powershell
Copy-Item .env.example .env
```

### Windows Command Prompt

```cmd
copy .env.example .env
```

Open the newly created `.env` file and configure the values:

```env
PORT=5000

JWT_SECRET=replace_with_a_long_random_secret

ADMIN_USERNAME=admin

ADMIN_PASSWORD=change_this_to_a_secure_password
```

### Environment Variables

| Variable | Description | Default |
|---|---|---|
| PORT | Backend server port | 5000 |
| JWT_SECRET | Secret key used for authentication tokens | Configure your own |
| ADMIN_USERNAME | Initial administrator username | admin |
| ADMIN_PASSWORD | Initial administrator password | Admin123! |

### Security Notice

- Change the default administrator password.
- Use a strong, randomly generated JWT secret.
- Never upload your actual `.env` file to GitHub.
- The `.env.example` file contains placeholders and is safe to share.

You can generate a random JWT secret using Node.js:

```bash
node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
```

Copy the generated value into your `JWT_SECRET` setting.

## Step 6: Start the Backend Server

From inside the `backend` directory, run:

```bash
node server.js
```

The backend server should start on:

```text
http://localhost:5000
```

Keep this terminal running while using the application.

---

# Frontend Setup

## Step 7: Open a Second Terminal

Open another PowerShell or Command Prompt window.

Navigate to the frontend directory:

```bash
cd Warehouse-Asset-Management-System/frontend
```

If your terminal is already inside the project folder:

```bash
cd frontend
```

## Step 8: Install Frontend Dependencies

```bash
npm install
```

## Step 9: Configure the Backend API URL

Create a `.env` file inside the `frontend` folder if required.

For local computer access, configure:

```env
VITE_API_URL=http://localhost:5000
```

## Step 10: Start the Frontend

```bash
npm run dev
```

Vite will display a local address, usually:

```text
http://localhost:5173
```

---

# Accessing the Application

Open your web browser and visit:

**Frontend:**

http://localhost:5173

**Backend:**

http://localhost:5000

The frontend and backend terminals must both remain running while using the system.

Login using the administrator account configured for your backend.

---

# Mobile Access

The application can also be accessed from a mobile phone connected to the same Wi-Fi network as the computer running the system.

## Step 1: Find Your Computer's IP Address

On Windows, open PowerShell and run:

```powershell
ipconfig
```

Find the IPv4 Address under your active Wi-Fi adapter.

Example:

```text
192.168.100.56
```

Replace this example with your actual IP address.

## Step 2: Configure the Frontend API URL

In the frontend `.env` file, set:

```env
VITE_API_URL=http://YOUR-COMPUTER-IP:5000
```

Example:

```env
VITE_API_URL=http://192.168.100.56:5000
```

## Step 3: Start the Frontend for Network Access

Stop the frontend if it is already running.

Then execute:

```bash
npm run dev -- --host 0.0.0.0
```

## Step 4: Access from Your Mobile Phone

On your mobile phone:

1. Connect to the same Wi-Fi network as the computer.
2. Open your mobile browser.
3. Enter the following address, replacing the IP with your computer's actual IP:

```text
http://192.168.100.56:5173
```

The application should open on your mobile device.

If access is blocked, check Windows Firewall and allow Node.js access on your private network.

---

# System Modules

| Module | Purpose |
|---|---|
| Dashboard | Overview of warehouse asset information |
| Assets | Registration, search, photographs, and asset tracking |
| Categories | Asset category management |
| Employees | Employee records |
| Assignments | Asset assignment and return management |
| Maintenance | Maintenance tracking and cost records |
| Reports | Reports and CSV export |
| Activity Logs | System activity tracking |
| Users | User management and permissions |

---

# Database

The system uses SQLite for storing application records.

The database is created and initialized by the backend application.

The database stores system information such as:

- Assets
- Categories
- Employees
- Assignments
- Maintenance records
- Users
- Activity logs

Uploaded asset photographs are stored by the backend.

The database and uploaded files are local to the server running the application. They are not included in the GitHub repository.

Regular backups of the database and uploaded photographs are recommended.

---

# Troubleshooting

### Backend is not starting

Check that Node.js is installed:

```bash
node --version
```

Install backend dependencies again if necessary:

```bash
cd backend
npm install
```

### Frontend is not starting

Navigate to the frontend directory:

```bash
cd frontend
npm install
npm run dev
```

### Cannot connect to the backend

Check:

- Backend server is running.
- Backend is using port 5000.
- Frontend API URL is correct.
- Both terminals are running.
- Firewall is not blocking the connection.

### Mobile cannot access the application

Check:

- Both devices are connected to the same Wi-Fi.
- The computer's IP address is correct.
- The frontend is running with `--host 0.0.0.0`.
- The frontend API URL uses the computer's IP address instead of `localhost`.
- Windows Firewall allows the connection.

---

# Project Objective

The objective of this project is to replace manual warehouse asset management with a centralized digital solution.

It helps improve:

- Asset tracking
- Record keeping
- Asset accountability
- Employee assignments
- Maintenance management
- Reporting
- Operational efficiency

---

# Repository

GitHub Repository:

https://github.com/rijab394158-alt/Warehouse-Asset-Management-System

---

# Developer

Warehouse Asset Management System

Developed as a warehouse asset management prototype.

---

## Screenshots

### Login
![Login](docs/screenshots/Login.png)

### Dashboard
![Dashboard](docs/screenshots/Dashboard.png)

### Asset Management
![Assets](docs/screenshots/Assets.png)

### Categories
![Categories](docs/screenshots/Categories.png)

### Employees
![Employees](docs/screenshots/Employees.png)

### Assignments
![Assignments](docs/screenshots/Assignments.png)

### Maintenance
![Maintenance](docs/screenshots/Maintainance.png)

### Reports
![Reports](docs/screenshots/Reports.png)

### Users
![Users](docs/screenshots/Users.png)

### Activity Logs
![ActivityLogs](docs/screenshots/ActivityLogs.png)

### Data Management
![Data Management](<docs/screenshots/Data management.png>)

---

## Demonstration Videos

1. [Demo Video 1](docs/demovideos/28.11.2026_14.40.40_REC.mp4)
2. [Demo Video 2](docs/demovideos/28.11.2026_14.41.55_REC.mp4)
3. [Demo Video 3](docs/demovideos/28.11.2026_14.46.09_REC.mp4)
4. [Demo Video 4](docs/demovideos/28.11.2026_14.49.57_REC.mp4)
5. [Demo Video 5](docs/demovideos/28.11.2026_15.38.31_REC.mp4)