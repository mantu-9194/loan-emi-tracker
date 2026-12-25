
import React, { useEffect, useState } from "react";
import {
  Table,
  Button,
  Card,
  Typography,
  Space,
  Modal,
  Form,
  Input,
  InputNumber,
  message,
  Popconfirm,
} from "antd";
import {
  PlusOutlined,
  ReloadOutlined,
  EditOutlined,
  DeleteOutlined,
} from "@ant-design/icons";
import api from "../services/api";

const { Title } = Typography;

function Members() {
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingMember, setEditingMember] = useState(null);
  const [form] = Form.useForm();

  const fetchMembers = async () => {
    try {
      setLoading(true);
      const response = await api.get("/members");
      setMembers(response.data.data || []);
    } catch (error) {
      message.error("Unable to load members");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchMembers();
  }, []);

  // Open add member popup
  const openAddModal = () => {
    setEditingMember(null);
    form.resetFields();
    setModalOpen(true);
  };

  // Open edit member popup
  const openEditModal = (member) => {
    setEditingMember(member);

    form.setFieldsValue({
      name: member.name,
      employee_id: member.employee_id,
      monthly_salary: member.monthly_salary,
    });

    setModalOpen(true);
  };

  // Save member
  const handleSaveMember = async (values) => {
    try {
      if (editingMember) {
        await api.put(`/members/${editingMember.id}`, values);
        message.success("Member updated successfully");
      } else {
        await api.post("/members", values);
        message.success("Member added successfully");
      }

      setModalOpen(false);
      form.resetFields();
      setEditingMember(null);
      fetchMembers();
    } catch (error) {
      message.error(
        error.response?.data?.message || "Unable to save member"
      );
    }
  };

  // Delete member
  const handleDeleteMember = async (id) => {
    try {
      await api.delete(`/members/${id}`);
      message.success("Member deleted successfully");
      fetchMembers();
    } catch (error) {
      message.error(
        error.response?.data?.message || "Unable to delete member"
      );
    }
  };

  const columns = [
    {
      title: "Member ID",
      dataIndex: "employee_id",
      key: "employee_id",
    },
    {
      title: "Member Name",
      dataIndex: "name",
      key: "name",
    },
    {
      title: "Monthly Salary",
      dataIndex: "monthly_salary",
      key: "monthly_salary",
      render: (salary) =>
        `₹${Number(salary).toLocaleString("en-IN")}`,
    },
    {
      title: "Created Date",
      dataIndex: "created_at",
      key: "created_at",
    },
    {
      title: "Actions",
      key: "actions",
      render: (_, record) => (
        <Space>
          <Button
            type="primary"
            ghost
            icon={<EditOutlined />}
            onClick={() => openEditModal(record)}
          >
            Edit
          </Button>

          <Popconfirm
            title="Delete this member?"
            description="Are you sure you want to delete this member?"
            onConfirm={() => handleDeleteMember(record.id)}
            okText="Yes"
            cancelText="No"
          >
            <Button danger icon={<DeleteOutlined />}>
              Delete
            </Button>
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <div style={{ padding: 24 }}>
      <Space
        style={{
          width: "100%",
          justifyContent: "space-between",
          marginBottom: 24,
        }}
      >
        <Title level={2}>Members Management</Title>

        <Space>
          <Button icon={<ReloadOutlined />} onClick={fetchMembers}>
            Refresh
          </Button>

          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={openAddModal}
          >
            Add Member
          </Button>
        </Space>
      </Space>

      <Card>
        <Table
          rowKey="id"
          columns={columns}
          dataSource={members}
          loading={loading}
          pagination={{ pageSize: 5 }}
        />
      </Card>

      <Modal
        title={editingMember ? "Edit Member" : "Add New Member"}
        open={modalOpen}
        onCancel={() => {
          setModalOpen(false);
          form.resetFields();
          setEditingMember(null);
        }}
        footer={null}
        destroyOnHidden
      >
        <Form
          form={form}
          layout="vertical"
          onFinish={handleSaveMember}
        >
          <Form.Item
            label="Member Name"
            name="name"
            rules={[
              { required: true, message: "Please enter member name" },
            ]}
          >
            <Input placeholder="Enter member name" />
          </Form.Item>

          <Form.Item
            label="Employee ID"
            name="employee_id"
            rules={[
              { required: true, message: "Please enter employee ID" },
            ]}
          >
            <Input placeholder="Enter employee ID" />
          </Form.Item>

          <Form.Item
            label="Monthly Salary (₹)"
            name="monthly_salary"
            rules={[
              { required: true, message: "Please enter monthly salary" },
              {
                type: "number",
                min: 1,
                message: "Salary must be greater than zero",
              },
            ]}
          >
            <InputNumber
              style={{ width: "100%" }}
              min={1}
              precision={0}
              placeholder="Enter monthly salary"
            />
          </Form.Item>

          <div style={{ textAlign: "right" }}>
            <Space>
              <Button onClick={() => {
                setModalOpen(false);
                form.resetFields();
                setEditingMember(null);
              }}>
                Cancel
              </Button>

              <Button type="primary" htmlType="submit">
                {editingMember ? "Update Member" : "Save Member"}
              </Button>
            </Space>
          </div>
        </Form>
      </Modal>
    </div>
  );
}

export default Members;
