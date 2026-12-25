
import React, { useEffect, useState } from "react";
import {
    Table,
    Button,
    Card,
    Typography,
    Space,
    Modal,
    Form,
    Select,
    InputNumber,
    DatePicker,
    message,
    Tag,
    Descriptions,
    Input
} from "antd";
import dayjs from "dayjs";
import { CheckCircleOutlined } from "@ant-design/icons";
import {
    PlusOutlined,
    ReloadOutlined,
    EyeOutlined,
} from "@ant-design/icons";
import api from "../services/api";

const { Title, Text } = Typography;

const formatCurrency = (amount) =>
    `₹${Number(amount || 0).toLocaleString("en-IN")}`;

function Loans() {
    const [loans, setLoans] = useState([]);
    const [members, setMembers] = useState([]);
    const [loading, setLoading] = useState(false);
    const [modalOpen, setModalOpen] = useState(false);
    const [detailsOpen, setDetailsOpen] = useState(false);
    const [selectedLoan, setSelectedLoan] = useState(null);
    const [form] = Form.useForm();
    const [paymentModalOpen, setPaymentModalOpen] = useState(false);
    const [selectedEmi, setSelectedEmi] = useState(null);
    const [paymentLoading, setPaymentLoading] = useState(false);
    const [searchText, setSearchText] = useState("");
    const [statusFilter, setStatusFilter] = useState("All");
    const [minPrincipal, setMinPrincipal] = useState(null);
    const [maxPrincipal, setMaxPrincipal] = useState(null);
    const [forecloseModalOpen, setForecloseModalOpen] = useState(false);
    const [forecloseLoading, setForecloseLoading] = useState(false);
    const [forecloseLoan, setForecloseLoan] = useState(null);
    const [paymentForm] = Form.useForm();
    const [topUpModalOpen, setTopUpModalOpen] = useState(false);
    const [topUpLoading, setTopUpLoading] = useState(false);
    const [topUpForm] = Form.useForm();

    const principal = Form.useWatch("principal", form);
    const tenure = Form.useWatch("tenure", form);

    const monthlyRate = 8 / 12 / 100;
    const foreclosurePrincipal = Number(forecloseLoan?.outstanding || 0);

    const foreclosureInterest = Math.round(
        foreclosurePrincipal *
        (Number(forecloseLoan?.annual_interest_rate || 8) / 12 / 100)
    );

    const foreclosureAmount =
        foreclosurePrincipal + foreclosureInterest;

    const previewEMI = () => {
        if (!principal || !tenure || principal <= 0 || tenure <= 0) {
            return 0;
        }

        const factor = Math.pow(1 + monthlyRate, tenure);

        return Math.round(
            (principal * monthlyRate * factor) / (factor - 1)
        );
    };

    const fetchLoans = async () => {
        try {
            setLoading(true);
            const response = await api.get("/loans");
            setLoans(response.data.data || []);
        } catch (error) {
            message.error("Unable to load loans");
        } finally {
            setLoading(false);
        }
    };

    const fetchMembers = async () => {
        try {
            const response = await api.get("/members");
            setMembers(response.data.data || []);
        } catch (error) {
            message.error("Unable to load members");
        }
    };

    useEffect(() => {
        fetchLoans();
        fetchMembers();
    }, []);

    const openAddModal = () => {
        form.resetFields();
        setModalOpen(true);
    };

    const handleCreateLoan = async (values) => {
        try {
            await api.post("/loans", {
                member_id: values.member_id,
                principal: values.principal,
                tenure: values.tenure,
            });

            message.success("Loan created successfully");
            setModalOpen(false);
            form.resetFields();
            fetchLoans();
        } catch (error) {
            message.error(
                error.response?.data?.message || "Unable to create loan"
            );
        }
    };

    const handleViewDetails = async (loanId) => {
        try {
            const response = await api.get(`/loans/${loanId}`);
            setSelectedLoan(response.data.data);
            setDetailsOpen(true);
        } catch (error) {
            message.error("Unable to load loan details");
        }
    };
    const openPaymentModal = (record) => {
        setSelectedEmi(record);

        paymentForm.setFieldsValue({
            amount_paid: record.emi_amount,
            payment_date: dayjs(),
        });

        setPaymentModalOpen(true);
    };

    const handleRecordPayment = async (values) => {
        if (!selectedLoan || !selectedEmi) return;

        try {
            setPaymentLoading(true);

            await api.post("/payments", {
                loan_id: selectedLoan.id,
                emi_number: selectedEmi.emi_number,
                amount_paid: values.amount_paid,
                payment_date: values.payment_date.format("YYYY-MM-DD"),
            });

            message.success("EMI payment recorded successfully");

            setPaymentModalOpen(false);
            paymentForm.resetFields();
            setSelectedEmi(null);

            // Refresh loan details and the main loan list.
            await handleViewDetails(selectedLoan.id);
            await fetchLoans();
        } catch (error) {
            message.error(
                error.response?.data?.message || "Unable to record EMI payment"
            );
        } finally {
            setPaymentLoading(false);
        }
    };
    const openForeclosureModal = () => {
        if (!selectedLoan || selectedLoan.status !== "Active") {
            return;
        }

        setForecloseLoan(selectedLoan);
        setForecloseModalOpen(true);
    };

    const handleForeclosure = async () => {
        if (!forecloseLoan) return;

        try {
            setForecloseLoading(true);

            const response = await api.post(
                `/loans/${forecloseLoan.id}/foreclose`
            );

            message.success(
                response.data.message || "Loan foreclosed successfully"
            );

            setForecloseModalOpen(false);
            setForecloseLoan(null);
            setDetailsOpen(false);
            setSelectedLoan(null);

            await fetchLoans();
            
        } catch (error) {
            message.error(
                error.response?.data?.message || "Unable to foreclose loan"
            );
        } finally {
            setForecloseLoading(false);
        }
    };

    const openTopUpModal = () => {
        if (
            !selectedLoan ||
            selectedLoan.status !== "Active" ||
            !selectedLoan.top_up_eligible
        ) {
            message.warning(
                "This loan is not eligible for a top-up"
            );
            return;
        }

        topUpForm.resetFields();
        setTopUpModalOpen(true);
    };

    const handleCreateTopUp = async (values) => {
        if (!selectedLoan) return;

        try {
            setTopUpLoading(true);

            const response = await api.post(
                `/loans/${selectedLoan.id}/top-up`,
                {
                    principal: values.principal,
                    tenure: values.tenure,
                }
            );

            message.success(
                response.data.message || "Top-up loan created successfully"
            );

            setTopUpModalOpen(false);
            topUpForm.resetFields();

            // Refresh the loan list and existing loan details.
            await fetchLoans();
            await handleViewDetails(selectedLoan.id);
        } catch (error) {
            message.error(
                error.response?.data?.message ||
                "Unable to create top-up loan"
            );
        } finally {
            setTopUpLoading(false);
        }
    };


    const columns = [
        {
            title: "Loan ID",
            dataIndex: "id",
            key: "id",
        },
        {
            title: "Member Name",
            dataIndex: "member_name",
            key: "member_name",
        },
        {
            title: "Member ID",
            dataIndex: "employee_id",
            key: "employee_id",
        },
        {
            title: "Principal",
            dataIndex: "principal",
            key: "principal",
            render: (value) => formatCurrency(value),
        },
        {
            title: "Tenure",
            dataIndex: "tenure",
            key: "tenure",
            render: (value) => `${value} months`,
        },
        {
            title: "Monthly EMI",
            dataIndex: "emi",
            key: "emi",
            render: (value) => formatCurrency(value),
        },
        {
            title: "Outstanding",
            dataIndex: "outstanding",
            key: "outstanding",
            render: (value) => formatCurrency(value),
        },
        {
            title: "Status",
            dataIndex: "status",
            key: "status",
            render: (value) => (
                <Tag color={value === "Active" ? "green" : "default"}>
                    {value}
                </Tag>
            ),
        },
        {
            title: "Action",
            key: "action",
            render: (_, record) => (
                <Button
                    type="primary"
                    ghost
                    icon={<EyeOutlined />}
                    onClick={() => handleViewDetails(record.id)}
                >
                    View Details
                </Button>
            ),
        },
    ];

    const scheduleColumns = [
        {
            title: "EMI No.",
            dataIndex: "emi_number",
            key: "emi_number",
        },
        {
            title: "Due Date",
            dataIndex: "due_date",
            key: "due_date",
        },
        {
            title: "EMI Amount",
            dataIndex: "emi_amount",
            key: "emi_amount",
            render: formatCurrency,
        },
        {
            title: "Principal",
            dataIndex: "principal_component",
            key: "principal_component",
            render: formatCurrency,
        },
        {
            title: "Interest",
            dataIndex: "interest_component",
            key: "interest_component",
            render: formatCurrency,
        },
        {
            title: "Outstanding",
            dataIndex: "outstanding_balance",
            key: "outstanding_balance",
            render: formatCurrency,
        },
        {
            title: "Payment Status",
            dataIndex: "payment_status",
            key: "payment_status",
            render: (status) => (
                <Tag color={status === "Paid" ? "green" : "orange"}>
                    {status || "Pending"}
                </Tag>
            ),
        },
        {
            title: "Action",
            key: "action",
            render: (_, record) =>
                record.payment_status === "Paid" ? (
                    <Tag color="green" icon={<CheckCircleOutlined />}>
                        Completed
                    </Tag>
                ) : (
                    <Button
                        type="primary"
                        size="small"
                        disabled={selectedLoan?.status === "Closed"}
                        onClick={() => openPaymentModal(record)}
                    >
                        Record Payment
                    </Button>
                ),
        },
    ];
    const filteredLoans = loans.filter((loan) => {
        const search = searchText.toLowerCase().trim();

        const matchesSearch =
            !search ||
            loan.member_name?.toLowerCase().includes(search) ||
            loan.employee_id?.toLowerCase().includes(search) ||
            String(loan.id).includes(search);

        const matchesStatus =
            statusFilter === "All" || loan.status === statusFilter;

        const matchesMin =
            minPrincipal === null || loan.principal >= minPrincipal;

        const matchesMax =
            maxPrincipal === null || loan.principal <= maxPrincipal;

        return (
            matchesSearch &&
            matchesStatus &&
            matchesMin &&
            matchesMax
        );
    });

    return (
        <div style={{ padding: 24 }}>
            <Space
                style={{
                    width: "100%",
                    justifyContent: "space-between",
                    marginBottom: 24,
                }}
            >
                <Title level={2}>Loan Management</Title>

                <Space>
                    <Button
                        icon={<ReloadOutlined />}
                        onClick={fetchLoans}
                    >
                        Refresh
                    </Button>

                    <Button
                        type="primary"
                        icon={<PlusOutlined />}
                        onClick={openAddModal}
                    >
                        Add Loan
                    </Button>
                </Space>
            </Space>

            <Card>
                <Space
                    wrap
                    style={{
                        width: "100%",
                        marginBottom: 20,
                    }}
                >
                    <Input
                        placeholder="Search member name, member ID or loan ID"
                        value={searchText}
                        onChange={(e) => setSearchText(e.target.value)}
                        allowClear
                        style={{ width: 280 }}
                    />

                    <Select
                        value={statusFilter}
                        onChange={setStatusFilter}
                        style={{ width: 150 }}
                        options={[
                            { label: "All Status", value: "All" },
                            { label: "Active", value: "Active" },
                            { label: "Closed", value: "Closed" },
                        ]}
                    />

                    <InputNumber
                        placeholder="Min principal"
                        min={0}
                        value={minPrincipal}
                        onChange={setMinPrincipal}
                        style={{ width: 150 }}
                    />

                    <InputNumber
                        placeholder="Max principal"
                        min={0}
                        value={maxPrincipal}
                        onChange={setMaxPrincipal}
                        style={{ width: 150 }}
                    />

                    <Button
                        onClick={() => {
                            setSearchText("");
                            setStatusFilter("All");
                            setMinPrincipal(null);
                            setMaxPrincipal(null);
                        }}
                    >
                        Clear Filters
                    </Button>
                </Space>

                <Table
                    rowKey="id"
                    columns={columns}
                    dataSource={filteredLoans}
                    loading={loading}
                    pagination={{ pageSize: 5 }}
                    scroll={{ x: 1100 }}
                />
            </Card>

            <Modal
                title="Create New Loan"
                open={modalOpen}
                onCancel={() => {
                    setModalOpen(false);
                    form.resetFields();
                }}
                footer={null}
                destroyOnHidden
            >
                <Form
                    form={form}
                    layout="vertical"
                    onFinish={handleCreateLoan}
                >
                    <Form.Item
                        label="Select Member"
                        name="member_id"
                        rules={[
                            { required: true, message: "Please select a member" },
                        ]}
                    >
                        <Select
                            placeholder="Choose a member"
                            showSearch
                            optionFilterProp="label"
                            options={members.map((member) => ({
                                value: member.id,
                                label: `${member.name} (${member.employee_id})`,
                            }))}
                        />
                    </Form.Item>

                    <Form.Item
                        label="Loan Principal (₹)"
                        name="principal"
                        rules={[
                            { required: true, message: "Please enter principal" },
                            { type: "number", min: 1, message: "Enter a valid amount" },
                        ]}
                    >
                        <InputNumber
                            style={{ width: "100%" }}
                            min={1}
                            precision={0}
                            placeholder="Enter loan amount"
                        />
                    </Form.Item>

                    <Form.Item
                        label="Tenure (Months)"
                        name="tenure"
                        rules={[
                            { required: true, message: "Please enter tenure" },
                            {
                                type: "number",
                                min: 1,
                                max: 360,
                                message: "Tenure must be between 1 and 360 months",
                            },
                        ]}
                    >
                        <InputNumber
                            style={{ width: "100%" }}
                            min={1}
                            max={360}
                            precision={0}
                            placeholder="Enter tenure"
                        />
                    </Form.Item>

                    <Card size="small" style={{ background: "#f5f7fa" }}>
                        <Space direction="vertical">
                            <Text type="secondary">Annual Interest Rate</Text>
                            <Text strong>8% (Reducing Balance)</Text>

                            <Text type="secondary">Estimated Monthly EMI</Text>
                            <Title level={3} style={{ margin: 0, color: "#1677ff" }}>
                                {formatCurrency(previewEMI())}
                            </Title>
                        </Space>
                    </Card>

                    <div style={{ textAlign: "right", marginTop: 20 }}>
                        <Space>
                            <Button
                                onClick={() => {
                                    setModalOpen(false);
                                    form.resetFields();
                                }}
                            >
                                Cancel
                            </Button>

                            <Button type="primary" htmlType="submit">
                                Create Loan
                            </Button>
                        </Space>
                    </div>
                </Form>
            </Modal>

            <Modal
                title="Confirm Loan Foreclosure"
                open={forecloseModalOpen}
                onCancel={() => {
                    if (!forecloseLoading) {
                        setForecloseModalOpen(false);
                        setForecloseLoan(null);
                    }
                }}
                onOk={handleForeclosure}
                okText="Confirm Foreclosure"
                okButtonProps={{
                    danger: true,
                    loading: forecloseLoading,
                }}
                cancelText="Cancel"
                closable={!forecloseLoading}
                maskClosable={!forecloseLoading}
            >
                {forecloseLoan && (
                    <>
                        <p>
                            Please review the foreclosure settlement details
                            before confirming.
                        </p>

                        <Descriptions bordered column={1} size="small">
                            <Descriptions.Item label="Loan ID">
                                {forecloseLoan.id}
                            </Descriptions.Item>

                            <Descriptions.Item label="Member">
                                {forecloseLoan.member_name}
                            </Descriptions.Item>

                            <Descriptions.Item label="Outstanding Principal">
                                {formatCurrency(foreclosurePrincipal)}
                            </Descriptions.Item>

                            <Descriptions.Item label="Annual Interest Rate">
                                {forecloseLoan.annual_interest_rate}%
                            </Descriptions.Item>

                            <Descriptions.Item label="Current Month's Interest">
                                {formatCurrency(foreclosureInterest)}
                            </Descriptions.Item>

                            <Descriptions.Item label="Future Interest">
                                <Text type="success" strong>
                                    Waived
                                </Text>
                            </Descriptions.Item>

                            <Descriptions.Item label="Final Settlement Amount">
                                <Text strong style={{ color: "#cf1322", fontSize: 18 }}>
                                    {formatCurrency(foreclosureAmount)}
                                </Text>
                            </Descriptions.Item>
                        </Descriptions>

                        <p style={{ marginTop: 16 }}>
                            <Text type="warning" strong>
                                Important:
                            </Text>{" "}
                            Confirming this action will close the loan and record
                            the foreclosure settlement. Future EMI interest will
                            be waived.
                        </p>
                    </>
                )}
            </Modal>


            <Modal
                title="Loan Details & EMI Schedule"
                open={detailsOpen}
                onCancel={() => {
                    setDetailsOpen(false);
                    setSelectedLoan(null);
                }}
                footer={null}
                width={1000}
            >
                {selectedLoan && (
                    <>
                        <Descriptions bordered column={2} size="small">
                            <Descriptions.Item label="Member Name">
                                {selectedLoan.member_name}
                            </Descriptions.Item>

                            <Descriptions.Item label="Member ID">
                                {selectedLoan.employee_id}
                            </Descriptions.Item>

                            <Descriptions.Item label="Principal">
                                {formatCurrency(selectedLoan.principal)}
                            </Descriptions.Item>

                            <Descriptions.Item label="Tenure">
                                {selectedLoan.tenure} months
                            </Descriptions.Item>

                            <Descriptions.Item label="Annual Interest">
                                {selectedLoan.annual_interest_rate}%
                            </Descriptions.Item>

                            <Descriptions.Item label="Monthly EMI">
                                {formatCurrency(selectedLoan.emi)}
                            </Descriptions.Item>

                            <Descriptions.Item label="Outstanding">
                                {formatCurrency(selectedLoan.outstanding)}
                            </Descriptions.Item>

                            <Descriptions.Item label="Status">
                                <Tag color="green">{selectedLoan.status}</Tag>
                            </Descriptions.Item>
                            <Descriptions.Item label="Principal Repaid">
                                {formatCurrency(selectedLoan.principal_repaid)}
                            </Descriptions.Item>

                            <Descriptions.Item label="Repayment Percentage">
                                <Text strong>
                                    {selectedLoan.repayment_percentage}%
                                </Text>
                            </Descriptions.Item>

                            <Descriptions.Item label="Top-up Eligibility">
                                {selectedLoan.top_up_eligible ? (
                                    <Tag color="success">Eligible</Tag>
                                ) : (
                                    <Tag color="default">
                                        {selectedLoan.status === "Closed"
                                            ? "Loan Closed"
                                            : "Not Eligible (33% Required)"}
                                    </Tag>
                                )}
                            </Descriptions.Item>
                        </Descriptions>
                        {selectedLoan.status === "Active" && (
                            <div
                                style={{
                                    display: "flex",
                                    justifyContent: "flex-end",
                                    gap: 10,
                                    marginTop: 16,
                                }}
                            >
                                {selectedLoan.top_up_eligible && (
                                    <Button
                                        type="primary"
                                        onClick={openTopUpModal}
                                    >
                                        Top-up Loan
                                    </Button>
                                )}

                                <Button
                                    danger
                                    onClick={openForeclosureModal}
                                >
                                    Foreclose Loan
                                </Button>
                            </div>
                        )}

                        <Title level={5} style={{ marginTop: 24 }}>
                            EMI Repayment Schedule
                        </Title>

                        <Table
                            rowKey="emi_number"
                            columns={scheduleColumns}
                            dataSource={selectedLoan.schedule || []}
                            pagination={false}
                            scroll={{ x: 850 }}
                            size="small"
                        />
                    </>
                )}
            </Modal>

            <Modal
                title="Create Top-up Loan"
                open={topUpModalOpen}
                onCancel={() => {
                    if (!topUpLoading) {
                        setTopUpModalOpen(false);
                        topUpForm.resetFields();
                    }
                }}
                footer={null}
                destroyOnHidden
                closable={!topUpLoading}
                maskClosable={!topUpLoading}
            >
                {selectedLoan && (
                    <>
                        <Descriptions
                            bordered
                            column={1}
                            size="small"
                            style={{ marginBottom: 20 }}
                        >
                            <Descriptions.Item label="Original Loan ID">
                                {selectedLoan.id}
                            </Descriptions.Item>

                            <Descriptions.Item label="Member">
                                {selectedLoan.member_name}
                            </Descriptions.Item>

                            <Descriptions.Item label="Original Principal">
                                {formatCurrency(selectedLoan.principal)}
                            </Descriptions.Item>

                            <Descriptions.Item label="Principal Repaid">
                                {formatCurrency(selectedLoan.principal_repaid)}
                            </Descriptions.Item>

                            <Descriptions.Item label="Repayment Percentage">
                                <Tag color="success">
                                    {selectedLoan.repayment_percentage}%
                                </Tag>
                            </Descriptions.Item>
                        </Descriptions>

                        <Text type="secondary">
                            Enter the new top-up loan amount and tenure.
                            The new loan will have a separate EMI schedule
                            at 8% annual reducing-balance interest.
                        </Text>

                        <Form
                            form={topUpForm}
                            layout="vertical"
                            onFinish={handleCreateTopUp}
                            style={{ marginTop: 20 }}
                        >
                            <Form.Item
                                label="Top-up Principal (₹)"
                                name="principal"
                                rules={[
                                    {
                                        required: true,
                                        message: "Please enter top-up principal",
                                    },
                                    {
                                        type: "number",
                                        min: 1,
                                        message: "Enter a valid amount",
                                    },
                                ]}
                            >
                                <InputNumber
                                    style={{ width: "100%" }}
                                    min={1}
                                    precision={0}
                                    placeholder="Enter top-up amount"
                                />
                            </Form.Item>

                            <Form.Item
                                label="Tenure (Months)"
                                name="tenure"
                                rules={[
                                    {
                                        required: true,
                                        message: "Please enter tenure",
                                    },
                                    {
                                        type: "number",
                                        min: 1,
                                        max: 360,
                                        message: "Tenure must be between 1 and 360 months",
                                    },
                                ]}
                            >
                                <InputNumber
                                    style={{ width: "100%" }}
                                    min={1}
                                    max={360}
                                    precision={0}
                                    placeholder="Enter tenure"
                                />
                            </Form.Item>

                            <Card size="small">
                                <Text type="secondary">
                                    Annual Interest Rate
                                </Text>
                                <Title level={5} style={{ margin: 0 }}>
                                    8% (Reducing Balance)
                                </Title>
                            </Card>

                            <div style={{ textAlign: "right", marginTop: 20 }}>
                                <Space>
                                    <Button
                                        onClick={() => {
                                            setTopUpModalOpen(false);
                                            topUpForm.resetFields();
                                        }}
                                        disabled={topUpLoading}
                                    >
                                        Cancel
                                    </Button>

                                    <Button
                                        type="primary"
                                        htmlType="submit"
                                        loading={topUpLoading}
                                    >
                                        Create Top-up Loan
                                    </Button>
                                </Space>
                            </div>
                        </Form>
                    </>
                )}
            </Modal>

            <Modal
                title="Record EMI Payment"
                open={paymentModalOpen}
                onCancel={() => {
                    setPaymentModalOpen(false);
                    setSelectedEmi(null);
                    paymentForm.resetFields();
                }}
                footer={null}
                destroyOnHidden
            >
                {selectedEmi && (
                    <>
                        <Descriptions bordered column={1} size="small">
                            <Descriptions.Item label="EMI Number">
                                {selectedEmi.emi_number}
                            </Descriptions.Item>

                            <Descriptions.Item label="Due Date">
                                {selectedEmi.due_date}
                            </Descriptions.Item>

                            <Descriptions.Item label="EMI Amount">
                                <Text strong>
                                    {formatCurrency(selectedEmi.emi_amount)}
                                </Text>
                            </Descriptions.Item>
                        </Descriptions>

                        <Form
                            form={paymentForm}
                            layout="vertical"
                            onFinish={handleRecordPayment}
                            style={{ marginTop: 20 }}
                        >
                            <Form.Item
                                label="Payment Amount (₹)"
                                name="amount_paid"
                                rules={[
                                    { required: true, message: "Please enter payment amount" },
                                    {
                                        type: "number",
                                        min: 1,
                                        message: "Enter a valid payment amount",
                                    },
                                ]}
                            >
                                <InputNumber
                                    style={{ width: "100%" }}
                                    min={1}
                                    precision={0}
                                />
                            </Form.Item>

                            <Form.Item
                                label="Payment Date"
                                name="payment_date"
                                rules={[
                                    { required: true, message: "Please select payment date" },
                                ]}
                            >
                                <DatePicker
                                    style={{ width: "100%" }}
                                    format="YYYY-MM-DD"
                                />
                            </Form.Item>

                            <div style={{ textAlign: "right" }}>
                                <Space>
                                    <Button
                                        onClick={() => setPaymentModalOpen(false)}
                                    >
                                        Cancel
                                    </Button>

                                    <Button
                                        type="primary"
                                        htmlType="submit"
                                        loading={paymentLoading}
                                    >
                                        Confirm Payment
                                    </Button>
                                </Space>
                            </div>
                        </Form>
                    </>
                )}
            </Modal>
        </div>
    );
}

export default Loans;
