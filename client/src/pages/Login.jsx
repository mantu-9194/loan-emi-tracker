
import React, { useState } from "react";
import {
  Form,
  Input,
  Button,
  Card,
  Typography,
  message,
} from "antd";
import {
  UserOutlined,
  LockOutlined,
  BankOutlined,
} from "@ant-design/icons";
import { useNavigate } from "react-router-dom";
import api from "../services/api";

const { Title, Text } = Typography;

const Login = () => {
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const handleLogin = async (values) => {
    try {
      setLoading(true);

      const response = await api.post("/auth/login", {
        username: values.username,
        password: values.password,
      });

      if (response.data.success) {
        sessionStorage.setItem(
          "loanTrackerUser",
          JSON.stringify(response.data.user)
        );

        message.success("Login successful!");

        navigate("/dashboard", { replace: true });
      }
    } catch (error) {
      message.error(
        error.response?.data?.message || "Unable to login"
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-page">
      <Card className="login-card" bordered={false}>
        <div className="login-logo">
          <BankOutlined />
        </div>

        <Title level={2} className="login-title">
          Loan EMI Tracker
        </Title>

        <Text type="secondary">
          Sign in to manage members and loans
        </Text>

        <Form
          layout="vertical"
          onFinish={handleLogin}
          requiredMark={false}
          className="login-form"
        >
          <Form.Item
            label="Username"
            name="username"
            rules={[
              {
                required: true,
                message: "Please enter your username",
              },
            ]}
          >
            <Input
              prefix={<UserOutlined />}
              placeholder="Enter username"
              size="large"
            />
          </Form.Item>

          <Form.Item
            label="Password"
            name="password"
            rules={[
              {
                required: true,
                message: "Please enter your password",
              },
            ]}
          >
            <Input.Password
              prefix={<LockOutlined />}
              placeholder="Enter password"
              size="large"
            />
          </Form.Item>

          <Form.Item>
            <Button
              type="primary"
              htmlType="submit"
              block
              size="large"
              loading={loading}
            >
              Sign In
            </Button>
          </Form.Item>
        </Form>

        <div className="login-demo">
          <Text type="secondary">
            Demo username: <strong>admin</strong>
          </Text>
          <br />
          <Text type="secondary">
            Demo password: <strong>admin123</strong>
          </Text>
        </div>
      </Card>
    </div>
  );
};

export default Login;
