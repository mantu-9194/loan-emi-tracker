import React, { useEffect, useState } from "react";
import {
  Card,
  Table,
  Typography,
  Button,
  Space,
  Statistic,
  Row,
  Col,
  message,
} from "antd";
import {
  DownloadOutlined,
  ReloadOutlined,
  FileExcelOutlined,
} from "@ant-design/icons";
import api from "../services/api";

const { Title } = Typography;

const formatCurrency = (amount) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount || 0);

function Reports() {
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(false);

  const fetchReports = async () => {
    try {
      setLoading(true);

      const response = await api.get("/reports/outstanding");

      if (response.data.success) {
        setReports(response.data.data);
      }
    } catch (error) {
      message.error(
        error.response?.data?.message || "Unable to fetch reports"
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchReports();
  }, []);

  const totalLoans = reports.reduce(
    (total, item) => total + Number(item.total_loans || 0),
    0
  );

  const totalPrincipal = reports.reduce(
    (total, item) => total + Number(item.total_principal || 0),
    0
  );

  const totalOutstanding = reports.reduce(
    (total, item) => total + Number(item.total_outstanding || 0),
    0
  );

  const columns = [
    {
      title: "Member Name",
      dataIndex: "member_name",
      key: "member_name",
    },
    {
      title: "Employee ID",
      dataIndex: "employee_id",
      key: "employee_id",
    },
    {
      title: "Monthly Salary",
      dataIndex: "monthly_salary",
      key: "monthly_salary",
      render: (value) => formatCurrency(value),
    },
    {
      title: "Total Loans",
      dataIndex: "total_loans",
      key: "total_loans",
    },
    {
      title: "Total Principal",
      dataIndex: "total_principal",
      key: "total_principal",
      render: (value) => formatCurrency(value),
    },
    {
      title: "Outstanding Amount",
      dataIndex: "total_outstanding",
      key: "total_outstanding",
      render: (value) => (
        <strong>{formatCurrency(value)}</strong>
      ),
    },
  ];

  const exportCSV = () => {
    if (reports.length === 0) {
      message.warning("No report data available to export");
      return;
    }

    const headers = [
      "Member Name",
      "Employee ID",
      "Monthly Salary",
      "Total Loans",
      "Total Principal",
      "Total Outstanding",
    ];

    const escapeCSV = (value) =>
      `"${String(value ?? "").replace(/"/g, '""')}"`;

    const rows = reports.map((item) => [
      item.member_name,
      item.employee_id,
      item.monthly_salary,
      item.total_loans,
      item.total_principal,
      item.total_outstanding,
    ]);

    const csvContent = [
      headers.map(escapeCSV).join(","),
      ...rows.map((row) => row.map(escapeCSV).join(",")),
    ].join("\r\n");

    const blob = new Blob(["\uFEFF" + csvContent], {
      type: "text/csv;charset=utf-8;",
    });

    const url = window.URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = "member-outstanding-report.csv";
    link.click();

    window.URL.revokeObjectURL(url);

    message.success("Report exported successfully");
  };

  return (
    <div style={{ padding: 24 }}>
      <Row justify="space-between" align="middle">
        <Col>
          <Title level={3}>Outstanding Reports</Title>
        </Col>

        <Col>
          <Space>
            <Button
              icon={<ReloadOutlined />}
              onClick={fetchReports}
              loading={loading}
            >
              Refresh
            </Button>

            <Button
              type="primary"
              icon={<DownloadOutlined />}
              onClick={exportCSV}
            >
              Export CSV
            </Button>
          </Space>
        </Col>
      </Row>

      <Row gutter={[16, 16]} style={{ marginBottom: 24 }}>
        <Col xs={24} sm={12} lg={8}>
          <Card>
            <Statistic
              title="Total Loans"
              value={totalLoans}
            />
          </Card>
        </Col>

        <Col xs={24} sm={12} lg={8}>
          <Card>
            <Statistic
              title="Total Principal"
              value={totalPrincipal}
              formatter={(value) => formatCurrency(value)}
            />
          </Card>
        </Col>

        <Col xs={24} sm={12} lg={8}>
          <Card>
            <Statistic
              title="Total Outstanding"
              value={totalOutstanding}
              formatter={(value) => formatCurrency(value)}
            />
          </Card>
        </Col>
      </Row>

      <Card
        title={
          <Space>
            <FileExcelOutlined />
            Member-wise Outstanding Details
          </Space>
        }
      >
        <Table
          rowKey="member_id"
          columns={columns}
          dataSource={reports}
          loading={loading}
          pagination={{ pageSize: 10 }}
          scroll={{ x: 900 }}
          locale={{
            emptyText: "No report data available",
          }}
        />
      </Card>
    </div>
  );
}

export default Reports;