import React, { useState, useEffect, useMemo } from 'react';
import { useCreateUserMutation } from '../../features/users/usersApi';
import { useGetEmployeesQuery } from '../../features/employees/employeesApi';
import { useGetRolesQuery } from '../../features/roles/rolesApi';
import Modal from '../../components/ui/Modal';
import Button from '../../components/ui/Button';
import Alert from '../../components/ui/Alert';
import { FormField, Input, Select } from '../../components/ui/FormField';
import { Eye, EyeOff, Search, X } from 'lucide-react';

const CreateUserModal = ({ isOpen, onClose, onSuccess, existingUsers = [] }) => {
  const [formData, setFormData] = useState({
    employeeId: '',
    username: '',
    password: '',
    isActive: true,
  });

  const [selectedRoleIds, setSelectedRoleIds] = useState([]);
  const [roleSearchTerm, setRoleSearchTerm] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  // RTK Query hooks
  const { data: empData, isLoading: loadingEmployees } = useGetEmployeesQuery({ withoutUser: true }, { skip: !isOpen });
  const { data: rolesData, isLoading: loadingRoles } = useGetRolesQuery(undefined, { skip: !isOpen });
  const [createUserMutation] = useCreateUserMutation();

  const employees = empData?.employees || [];
  const roles = rolesData?.roles || [];
  const loadingData = loadingEmployees || loadingRoles;

  // Set of employee IDs that already have a User account (active or inactive)
  const existingUserEmployeeIds = useMemo(() => new Set(
    existingUsers
      .map((u) => (u.employee?._id || u.employee)?.toString())
      .filter(Boolean)
  ), [existingUsers]);

  // Eligible employees: only employees who do not already have a user account
  const eligibleEmployees = useMemo(() => {
    return employees.filter((emp) => !existingUserEmployeeIds.has(emp._id?.toString()));
  }, [employees, existingUserEmployeeIds]);

  useEffect(() => {
    if (!isOpen) return;

    // Reset form state
    setFormData({
      employeeId: '',
      username: '',
      password: '',
      isActive: true,
    });
    setSelectedRoleIds([]);
    setRoleSearchTerm('');
    setErrorMessage('');
    setSuccessMessage('');
  }, [isOpen]);

  if (!isOpen) return null;

  const handleChange = (e) => {
    const { name, value, type } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: name === 'username' ? value.toLowerCase().trim() : type === 'checkbox' ? e.target.checked : value,
    }));
  };

  const toggleRoleSelection = (roleId) => {
    setSelectedRoleIds((prev) =>
      prev.includes(roleId) ? prev.filter((id) => id !== roleId) : [...prev, roleId]
    );
  };

  const removeRoleSelection = (roleId) => {
    setSelectedRoleIds((prev) => prev.filter((id) => id !== roleId));
  };

  const filteredRoles = roles.filter((r) => {
    if (!roleSearchTerm.trim()) return true;
    const term = roleSearchTerm.toLowerCase();
    const name = (r.roleName || '').toLowerCase();
    const desc = (r.description || '').toLowerCase();
    return name.includes(term) || desc.includes(term);
  });

  const validate = () => {
    if (!formData.employeeId) {
      return 'Please select an employee.';
    }
    if (existingUserEmployeeIds.has(formData.employeeId?.toString())) {
      return 'This employee already has a user account.';
    }
    if (!formData.username.trim()) {
      return 'Username is required.';
    }
    if (!formData.password) {
      return 'Password is required.';
    }
    if (formData.password.length < 6) {
      return 'Password must be at least 6 characters long.';
    }
    if (!selectedRoleIds || selectedRoleIds.length === 0) {
      return 'At least one assigned role is required.';
    }
    return null;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const valError = validate();
    if (valError) {
      setErrorMessage(valError);
      return;
    }

    setSubmitting(true);
    setErrorMessage('');
    setSuccessMessage('');

    try {
      await createUserMutation({
        employeeId: formData.employeeId,
        username: formData.username,
        password: formData.password,
        roleIds: selectedRoleIds,
        isActive: formData.isActive === 'true' || formData.isActive === true,
      }).unwrap();

      setSuccessMessage('ERP User account created successfully!');
      setTimeout(() => {
        if (onSuccess) onSuccess();
        onClose();
      }, 800);
    } catch (err) {
      const apiMsg = err?.data?.message || err?.message || 'Failed to create user account.';
      setErrorMessage(apiMsg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Create ERP User Account"
      maxWidth="540px"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button variant="primary" onClick={handleSubmit} loading={submitting}>
            Create User Account
          </Button>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="form-grid">
        {errorMessage && (
          <div style={{ gridColumn: 'span 2' }}>
            <Alert type="danger" message={errorMessage} onClose={() => setErrorMessage('')} />
          </div>
        )}

        {successMessage && (
          <div style={{ gridColumn: 'span 2' }}>
            <Alert type="success" message={successMessage} />
          </div>
        )}

        {/* Employee Selection */}
        <FormField label="Select Employee" required fullWidth helperText="Choose an employee to grant ERP login access.">
          <Select
            name="employeeId"
            value={formData.employeeId}
            onChange={handleChange}
            disabled={submitting || loadingData}
          >
            <option value="">
              {loadingData
                ? '-- Loading eligible employees... --'
                : eligibleEmployees.length === 0
                ? '-- No eligible employees available --'
                : '-- Select Employee --'}
            </option>
            {eligibleEmployees.map((emp) => (
              <option key={emp._id} value={emp._id}>
                {emp.employeeCode}
              </option>
            ))}
          </Select>
        </FormField>

        {/* Username Input */}
        <FormField label="ERP Username" required fullWidth helperText="System login identifier (lowercase)">
          <Input
            name="username"
            placeholder="Username"
            value={formData.username}
            onChange={handleChange}
            disabled={submitting}
          />
        </FormField>

        {/* Password Input with Toggle */}
        <FormField label="Password" required fullWidth>
          <div style={{ position: 'relative' }}>
            <Input
              type={showPassword ? 'text' : 'password'}
              name="password"
              placeholder="Enter secure password"
              value={formData.password}
              onChange={handleChange}
              disabled={submitting}
              style={{ paddingRight: '36px' }}
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              style={{
                position: 'absolute',
                right: '8px',
                top: '50%',
                transform: 'translateY(-50%)',
                background: 'none',
                border: 'none',
                cursor: 'pointer',
                color: 'var(--neutral-500)',
                padding: '4px',
              }}
              title={showPassword ? 'Hide Password' : 'Show Password'}
            >
              {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
        </FormField>

        {/* Searchable Multi-Role Selection */}
        <FormField label="Assigned Roles" required fullWidth helperText="Search and select one or more system roles. Permissions are the union of all assigned roles.">
          <div style={{ border: '1px solid var(--neutral-300)', borderRadius: '6px', padding: '10px', backgroundColor: '#ffffff' }}>
            {/* Search bar */}
            <div className="relative flex-1 min-w-[220px]" style={{ marginBottom: '8px' }}>
              <Search size={15} style={{ color: 'var(--neutral-400)', position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)' }} />
              <Input
                placeholder="Search roles..."
                value={roleSearchTerm}
                onChange={(e) => setRoleSearchTerm(e.target.value)}
                disabled={submitting || loadingData}
                style={{ fontSize: '13px', paddingLeft: '32px' }}
              />
            </div>

            {/* Roles Checkbox List */}
            <div
              style={{
                maxHeight: '140px',
                overflowY: 'auto',
                border: '1px solid var(--neutral-200)',
                borderRadius: '4px',
                backgroundColor: 'var(--neutral-50)',
                padding: '4px 0'
              }}
            >
              {loadingData ? (
                <div style={{ padding: '12px', fontSize: '13px', color: 'var(--neutral-500)', textAlign: 'center' }}>
                  Loading roles...
                </div>
              ) : filteredRoles.length === 0 ? (
                <div style={{ padding: '12px', fontSize: '13px', color: 'var(--neutral-500)', textAlign: 'center' }}>
                  {roles.length === 0 ? 'No roles available.' : `No roles found matching "${roleSearchTerm}"`}
                </div>
              ) : (
                filteredRoles.map((r) => {
                  const isSelected = selectedRoleIds.includes(r._id);
                  return (
                    <label
                      key={r._id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                        padding: '6px 12px',
                        cursor: 'pointer',
                        backgroundColor: isSelected ? 'var(--primary-50)' : 'transparent',
                        fontSize: '13px',
                        transition: 'background-color 0.15s ease'
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleRoleSelection(r._id)}
                        disabled={submitting}
                        style={{ cursor: 'pointer', accentColor: 'var(--primary-600)' }}
                      />
                      <span style={{ fontWeight: isSelected ? 600 : 400, color: 'var(--neutral-900)' }}>
                        {r.roleName}
                      </span>
                      {r.description && (
                        <span className="text-xs text-slate-500">
                          ({r.description})
                        </span>
                      )}
                    </label>
                  );
                })
              )}
            </div>

            {/* Selected Role Chips */}
            {selectedRoleIds.length > 0 && (
              <div style={{ marginTop: '10px' }}>
                <div style={{ fontSize: '12px', fontWeight: 600, color: 'var(--neutral-700)', marginBottom: '4px' }}>
                  Selected ({selectedRoleIds.length}):
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                  {selectedRoleIds.map((roleId) => {
                    const roleObj = roles.find((r) => r._id === roleId);
                    const roleName = roleObj?.roleName || 'Role';
                    return (
                      <span
                        key={roleId}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px',
                          backgroundColor: 'var(--primary-100)',
                          color: 'var(--primary-800)',
                          border: '1px solid var(--primary-200)',
                          borderRadius: '14px',
                          padding: '2px 8px',
                          fontSize: '12px',
                          fontWeight: 600
                        }}
                      >
                        {roleName}
                        <button
                          type="button"
                          onClick={() => removeRoleSelection(roleId)}
                          disabled={submitting}
                          style={{
                            background: 'none',
                            border: 'none',
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            padding: '0',
                            marginLeft: '2px',
                            color: 'var(--primary-700)'
                          }}
                          title={`Remove ${roleName}`}
                        >
                          <X size={12} />
                        </button>
                      </span>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </FormField>

        {/* Account Status */}
        <FormField label="Account Status" required fullWidth>
          <Select
            name="isActive"
            value={String(formData.isActive)}
            onChange={handleChange}
            disabled={submitting}
          >
            <option value="true">Active (Access Enabled)</option>
            <option value="false">Inactive (Access Disabled)</option>
          </Select>
        </FormField>
      </form>
    </Modal>
  );
};

export default CreateUserModal;
