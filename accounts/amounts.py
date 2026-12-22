from decimal import Decimal

from django import forms


class ProjectAmountField(forms.DecimalField):
    default_error_messages = {
        'required': 'مبلغ را وارد کنید.',
        'invalid': 'مبلغ را به عدد وارد کنید.',
        'min_value': 'مبلغ باید بیشتر از ۱٬۰۰۰ تومان باشد.',
        'max_digits': 'مبلغ حداکثر ۱۰ رقم صحیح و ۲ رقم اعشار دارد.',
        'max_whole_digits': 'مبلغ نباید بیشتر از ۱۰ رقم صحیح داشته باشد.',
        'max_decimal_places': 'مبلغ حداکثر ۲ رقم اعشار دارد.',
    }

    def __init__(self):
        super().__init__(min_value=Decimal('1000.01'), max_digits=12, decimal_places=2)
