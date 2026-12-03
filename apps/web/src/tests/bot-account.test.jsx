// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import BotAccountAction from '../components/BotAccountAction';
import { AuthContext } from '../state/contexts';
import { api } from '../lib/api';
vi.mock('../lib/api', () => ({ api: vi.fn() }));
afterEach(() => { cleanup(); vi.clearAllMocks(); });
const user={id:'customer-1',fullName:'Khách hàng',phone:'0901234567',hasPassword:true};
const mount=(action,account=user)=>{const setUser=vi.fn();render(<MemoryRouter><AuthContext.Provider value={{user:account,setUser}}><BotAccountAction action={action}/></AuthContext.Provider></MemoryRouter>);return setUser;};
it('requires review before profile update and targets only authenticated /me',async()=>{
 const setUser=mount('profile');fireEvent.change(screen.getByLabelText('Họ và tên'),{target:{value:'Tên mới'}});fireEvent.click(screen.getByText('Xem lại thay đổi hồ sơ'));expect(api).not.toHaveBeenCalled();
 api.mockResolvedValueOnce({user:{...user,fullName:'Tên mới'}});fireEvent.click(screen.getByText('Xác nhận lưu hồ sơ'));
 await waitFor(()=>expect(setUser).toHaveBeenCalledWith({...user,fullName:'Tên mới'}));expect(api).toHaveBeenCalledWith('/auth/me',{method:'PATCH',body:{fullName:'Tên mới',phone:user.phone}});
});
it('submits passwords only to auth endpoint and clears session after success',async()=>{
 const setUser=mount('password');api.mockResolvedValueOnce({});
 for(const [label,value] of [['Mật khẩu hiện tại','Current@2026'],['Mật khẩu mới','NewPass@2026'],['Xác nhận mật khẩu mới','NewPass@2026']])fireEvent.change(screen.getByLabelText(label),{target:{value}});
 fireEvent.click(screen.getByText('Xác nhận đổi mật khẩu'));await waitFor(()=>expect(setUser).toHaveBeenCalledWith(null));expect(api).toHaveBeenCalledTimes(1);expect(api.mock.calls[0][0]).toBe('/auth/password');
});
it('requires login before displaying account edit forms',()=>{mount('profile',null);expect(screen.queryByLabelText('Họ và tên')).toBeNull();expect(screen.getByText('Đăng nhập để tiếp tục').getAttribute('href')).toBe('/dang-nhap');});
