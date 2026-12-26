from unittest import TestCase

from metricapi.validators import MetricValueDataValidator, MetricValidationError


class MetricValueValidator(TestCase):
    def setUp(self) -> None:
        self.sut = MetricValueDataValidator()

    def test_validate_number_data(self):
        data = {"value": 1}

        self.sut.check_number_data(data=data)
        data = {"value": "Hello"}

        with self.assertRaises(MetricValidationError):
            self.sut.check_number_data(data=data)

    def test_validate_percentage_data(self):
        data = {"value": 1.1}
        self.sut.check_percentage_data(data=data)

        data = {"value": 1}
        self.sut.check_percentage_data(data=data)

        data = {"value": "Hello"}

        with self.assertRaises(MetricValidationError):
            self.sut.check_percentage_data(data=data)

        data = {"value": -1}

        with self.assertRaises(MetricValidationError):
            self.sut.check_percentage_data(data=data)

    def test_validate_label_data(self):
        data = {"value": "hello world"}
        self.sut.check_label_data(data=data)

        data = {"value": 1}
        with self.assertRaises(MetricValidationError):
            self.sut.check_label_data(data)

        data = {"value": ["hello", "world"]}

        with self.assertRaises(MetricValidationError):
            self.sut.check_label_data(data=data)

    def test_validate_list_label_data(self):
        data = {"value": ["hello", "world"]}
        self.sut.check_list_of_label_data(data=data)

        data = {"value": 1}
        with self.assertRaises(MetricValidationError):
            self.sut.check_list_of_label_data(data)

        data = {"value": "hello world"}
        with self.assertRaises(MetricValidationError):
            self.sut.check_list_of_label_data(data=data)

    def test_validate_list_number_data(self):
        data = {"value": [1, 2, 3, 3.5, -1]}
        self.sut.check_list_of_number_data(data=data)

        data = {"value": 1}
        with self.assertRaises(MetricValidationError):
            self.sut.check_list_of_number_data(data)

        data = {"value": ["hello", "world"]}
        with self.assertRaises(MetricValidationError):
            self.sut.check_list_of_number_data(data=data)

        data = {"value": "hello world"}
        with self.assertRaises(MetricValidationError):
            self.sut.check_list_of_number_data(data=data)

    def test_validate_list_label_bool_data(self):
        data = {
            "value": [
                {"label": "Hello", "value": False},
                {"label": "World", "value": True},
            ]
        }
        self.sut.check_list_of_label_and_boolean_data(data=data)

        data = {
            "value": [
                {"label": "Hello", "value": 1},
                {"label": "World", "value": True},
            ]
        }
        with self.assertRaises(MetricValidationError):
            self.sut.check_list_of_label_and_boolean_data(data)

        data = {"value": 1}
        with self.assertRaises(MetricValidationError):
            self.sut.check_list_of_label_and_boolean_data(data)

        data = {"value": ["hello", "world"]}
        with self.assertRaises(MetricValidationError):
            self.sut.check_list_of_label_and_boolean_data(data=data)

        data = {"value": "hello world"}
        with self.assertRaises(MetricValidationError):
            self.sut.check_list_of_label_and_boolean_data(data=data)

    def test_validate_list_label_number_data(self):
        data = {
            "value": [
                {"label": "Hello", "value": 1},
                {"label": "World", "value": 2},
                {"label": "World", "value": 2.1},
                {"label": "World", "value": -2.1},
            ]
        }
        self.sut.check_list_of_label_number_data(data=data)

        data = {
            "value": [
                {"label": "Hello", "value": False},
                {"label": "World", "value": True},
            ]
        }
        with self.assertRaises(MetricValidationError):
            self.sut.check_list_of_label_number_data(data)

        data = {
            "value": [
                {"label": "Hello", "value": 1},
                {"label": "World", "value": True},
            ]
        }
        with self.assertRaises(MetricValidationError):
            self.sut.check_list_of_label_number_data(data)

        data = {"value": 1}
        with self.assertRaises(MetricValidationError):
            self.sut.check_list_of_label_number_data(data)

        data = {"value": ["hello", "world"]}
        with self.assertRaises(MetricValidationError):
            self.sut.check_list_of_label_number_data(data=data)

        data = {"value": "hello world"}
        with self.assertRaises(MetricValidationError):
            self.sut.check_list_of_label_number_data(data=data)

    def test_validate_list_label_percentage_data(self):
        data = {
            "value": [
                {"label": "Hello", "value": 1},
                {"label": "World", "value": 2},
                {"label": "World", "value": 2.1},
            ]
        }
        self.sut.check_list_of_label_percentage_data(data=data)

        data = {
            "value": [
                {"label": "Hello", "value": False},
                {"label": "World", "value": True},
            ]
        }
        with self.assertRaises(MetricValidationError):
            self.sut.check_list_of_label_percentage_data(data)

        data = {
            "value": [
                {"label": "Hello", "value": 1},
                {"label": "World", "value": -1},
            ]
        }
        with self.assertRaises(MetricValidationError):
            self.sut.check_list_of_label_percentage_data(data)
        data = {
            "value": [
                {"label": "Hello", "value": 1},
                {"label": "World", "value": True},
            ]
        }
        with self.assertRaises(MetricValidationError):
            self.sut.check_list_of_label_percentage_data(data)

        data = {"value": 1}
        with self.assertRaises(MetricValidationError):
            self.sut.check_list_of_label_percentage_data(data)

        data = {"value": ["hello", "world"]}
        with self.assertRaises(MetricValidationError):
            self.sut.check_list_of_label_percentage_data(data=data)

        data = {"value": "hello world"}
        with self.assertRaises(MetricValidationError):
            self.sut.check_list_of_label_percentage_data(data=data)
