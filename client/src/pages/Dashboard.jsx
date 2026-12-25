
import React, { useEffect, useState } from "react";
import {
  Card,
  Col,
  Row,
  Typography,
  Button,
  Space,
  Statistic,
  Table,
  Tag,
  message,
} from "antd";

import {
  TeamOutlined,
  BankOutlined,
  WalletOutlined,
  LogoutOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  ReloadOutlined,
  FileTextOutlined,
  PlusOutlined,
  EyeOutlined,
} from "@ant-design/icons";

import { useNavigate } from "react-router-dom";
import api from "../services/api";

const { Title, Text } = Typography;

const formatCurrency = (amount) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount || 0);

const Dashboard = () => {
  const navigate = useNavigate();

  const [members, setMembers] = useState([]);
  const [loans, setLoans] = useState([]);
  const [loading, setLoading] = useState(false);

  const user = JSON.parse(
    sessionStorage.getItem("loanTrackerUser") || "{}"
  );

  const fetchDashboardData = async () => {
    try {
      setLoading(true);

      const [membersResponse, loansResponse] = await Promise.all([
        api.get("/members"),
        api.get("/loans"),
      ]);

      setMembers(membersResponse.data.data || []);
      setLoans(loansResponse.data.data || []);
    } catch (error) {
      message.error("Unable to load dashboard information");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboardData();
  }, []);

  const totalMembers = members.length;
  const totalLoans = loans.length;

  const activeLoans = loans.filter(
    (loan) => loan.status === "Active"
  ).length;

  const closedLoans = loans.filter(
    (loan) => loan.status === "Closed"
  ).length;

  const totalPrincipal = loans.reduce(
    (total, loan) => total + Number(loan.principal || 0),
    0
  );

  const totalOutstanding = loans.reduce(
    (total, loan) => total + Number(loan.outstanding || 0),
    0
  );

  const handleLogout = () => {
    sessionStorage.removeItem("loanTrackerUser");
    navigate("/login", { replace: true });
  };

  const recentLoanColumns = [
    {
      title: "Loan ID",
      dataIndex: "id",
      key: "id",
    },
    {
      title: "Member",
      dataIndex: "member_name",
      key: "member_name",
    },
    {
      title: "Principal",
      dataIndex: "principal",
      key: "principal",
      render: formatCurrency,
    },
    {
      title: "EMI",
      dataIndex: "emi",
      key: "emi",
      render: formatCurrency,
    },
    {
      title: "Outstanding",
      dataIndex: "outstanding",
      key: "outstanding",
      render: formatCurrency,
    },
    {
      title: "Status",
      dataIndex: "status",
      key: "status",
      render: (status) => (
        <Tag color={status === "Active" ? "green" : "default"}>
          {status}
        </Tag>
      ),
    },
  ];

  return (
    <div className="dashboard-page" style={{ padding: 24 }}>
      <div
        className="dashboard-header"
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 16,
          marginBottom: 24,
        }}
      >
        <div>
          <Title level={3} style={{ marginBottom: 4 }}>
            Loan EMI Tracker
          </Title>

          <Text type="secondary">
            Welcome, {user.username || "Staff"}
          </Text>
        </div>

        <Space wrap>
          <Button
            icon={<ReloadOutlined />}
            onClick={fetchDashboardData}
            loading={loading}
          >
            Refresh
          </Button>

          <Button
            danger
            icon={<LogoutOutlined />}
            onClick={handleLogout}
          >
            Logout
          </Button>
        </Space>
      </div>

      <Title level={4}>Dashboard Overview</Title>

      <Row gutter={[16, 16]}>
        <Col xs={24} sm={12} lg={8}>
          <Card>
            <Statistic
              title="Total Members"
              value={totalMembers}
              prefix={<TeamOutlined />}
              loading={loading}
            />
          </Card>
        </Col>

        <Col xs={24} sm={12} lg={8}>
          <Card>
            <Statistic
              title="Total Loans"
              value={totalLoans}
              prefix={<BankOutlined />}
              loading={loading}
            />
          </Card>
        </Col>

        <Col xs={24} sm={12} lg={8}>
          <Card>
            <Statistic
              title="Total Outstanding"
              value={totalOutstanding}
              formatter={(value) => formatCurrency(value)}
              prefix={<WalletOutlined />}
              loading={loading}
            />
          </Card>
        </Col>

        <Col xs={24} sm={12} lg={8}>
          <Card>
            <Statistic
              title="Active Loans"
              value={activeLoans}
              prefix={<ClockCircleOutlined />}
              loading={loading}
            />
          </Card>
        </Col>

        <Col xs={24} sm={12} lg={8}>
          <Card>
            <Statistic
              title="Closed Loans"
              value={closedLoans}
              prefix={<CheckCircleOutlined />}
              loading={loading}
            />
          </Card>
        </Col>

        <Col xs={24} sm={12} lg={8}>
          <Card>
            <Statistic
              title="Total Principal"
              value={totalPrincipal}
              formatter={(value) => formatCurrency(value)}
              prefix={<FileTextOutlined />}
              loading={loading}
            />
          </Card>
        </Col>
      </Row>

      <Card
        title="Recent Loans"
        style={{ marginTop: 24 }}
        extra={
          <Button
            type="link"
            onClick={() => navigate("/loans")}
            icon={<EyeOutlined />}
          >
            View All
          </Button>
        }
      >
        <Table
          rowKey="id"
          columns={recentLoanColumns}
          dataSource={loans.slice(0, 5)}
          loading={loading}
          pagination={false}
          scroll={{ x: 800 }}
          locale={{
            emptyText: "No loans available",
          }}
        />
      </Card>

      <Card
        className="dashboard-welcome"
        style={{ marginTop: 24 }}
      >
        <Title level={4}>
          Welcome to your Loan Management System
        </Title>

        <Text type="secondary">
          Manage members, create loans, track EMI repayments
          and generate outstanding reports from one place.
        </Text>

        <div style={{ marginTop: 20 }}>
          <Space wrap>
            <Button
              type="primary"
              icon={<TeamOutlined />}
              onClick={() => navigate("/members")}
            >
              Members
            </Button>

            <Button
              icon={<PlusOutlined />}
              onClick={() => navigate("/loans")}
            >
              Manage Loans
            </Button>

            <Button
              icon={<FileTextOutlined />}
              onClick={() => navigate("/reports")}
            >
              View Reports
            </Button>
          </Space>
        </div>
      </Card>
    </div>
  );
};

export default Dashboard;
